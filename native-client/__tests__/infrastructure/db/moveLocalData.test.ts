import type { SqlDatabase } from '@/application/ports/SqlDatabase';
import { NodeSqliteDatabase } from '@/infrastructure/db/NodeSqliteDatabase';
import { migrations } from '@/infrastructure/db/migrations';
import { runMigrations } from '@/infrastructure/db/migrations/runner';
import { moveLocalData } from '@/infrastructure/db/moveLocalData';

async function migrated(): Promise<SqlDatabase> {
  const db = NodeSqliteDatabase.openInMemory();
  await runMigrations(db, migrations);
  return db;
}

const outbox = (db: SqlDatabase) =>
  db.query<{ entity_id: string; change_id: string }>(
    'SELECT entity_id, change_id FROM outbox ORDER BY id',
  );

async function queue(db: SqlDatabase, entityId: string, changeId: string) {
  await db.execute(
    "INSERT INTO outbox (entity, op, entity_id, payload, change_id, created_at) VALUES ('note', 'upsert', ?, '{}', ?, 1)",
    [entityId, changeId],
  );
}

let guest: SqlDatabase;
let account: SqlDatabase;
beforeEach(async () => {
  guest = await migrated();
  account = await migrated();
});
afterEach(async () => {
  await guest.close();
  await account.close();
});

it('copies rows and queued changes into the account, then empties the guest', async () => {
  await guest.execute(
    "INSERT INTO notes (note_id, title) VALUES ('g1', 'guest page')",
  );
  await queue(guest, 'g1', 'c-guest');
  await account.execute(
    "INSERT INTO notes (note_id, title) VALUES ('a1', 'account page')",
  );
  await queue(account, 'a1', 'c-account');

  await moveLocalData(guest, account);

  const titles = await account.query<{ title: string }>(
    'SELECT title FROM notes ORDER BY note_id',
  );
  expect(titles.map(r => r.title)).toEqual(['account page', 'guest page']);
  // Both survive: the guest entry gets a new outbox id after the account's.
  expect(await outbox(account)).toEqual([
    { entity_id: 'a1', change_id: 'c-account' },
    { entity_id: 'g1', change_id: 'c-guest' },
  ]);
  expect(await guest.query('SELECT * FROM notes')).toEqual([]);
  expect(await outbox(guest)).toEqual([]);
});

it('keeps the account row when an id exists in both', async () => {
  await guest.execute(
    "INSERT INTO notes (note_id, title) VALUES ('same', 'guest')",
  );
  await account.execute(
    "INSERT INTO notes (note_id, title) VALUES ('same', 'account')",
  );
  await moveLocalData(guest, account);
  expect(await account.query('SELECT title FROM notes')).toEqual([
    { title: 'account' },
  ]);
});

it('leaves the sync cursor of the account alone', async () => {
  await guest.execute(
    "INSERT INTO sync_state (key, value) VALUES ('cursor', '5')",
  );
  await moveLocalData(guest, account);
  expect(await account.query('SELECT * FROM sync_state')).toEqual([]);
});

it('changes neither database when the copy fails', async () => {
  await guest.execute(
    "INSERT INTO notes (note_id, title) VALUES ('g1', 'guest page')",
  );
  await queue(guest, 'g1', 'dup');
  await queue(account, 'a1', 'dup'); // change_id is UNIQUE: the copy fails
  await expect(moveLocalData(guest, account)).rejects.toThrow();
  expect(await account.query('SELECT * FROM notes')).toEqual([]);
  expect(await guest.query('SELECT note_id FROM notes')).toEqual([
    { note_id: 'g1' },
  ]);
});
