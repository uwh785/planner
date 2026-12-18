import type { SqlDatabase } from '@/application/ports/SqlDatabase';
import { NodeSqliteDatabase } from '@/infrastructure/db/NodeSqliteDatabase';
import { migrations } from '@/infrastructure/db/migrations';
import { runMigrations } from '@/infrastructure/db/migrations/runner';

describe('migration 004 (notes)', () => {
  let db: SqlDatabase;
  beforeEach(() => {
    db = NodeSqliteDatabase.openInMemory();
  });
  afterEach(() => db.close());

  it('is the fourth migration', () => {
    expect(migrations[3]).toMatchObject({ version: 4 });
  });

  it('creates notes with blank defaults', async () => {
    await runMigrations(db, migrations);
    await db.execute('INSERT INTO notes (note_id) VALUES (?)', ['n1']);
    const [row] = await db.query<Record<string, unknown>>(
      'SELECT * FROM notes',
    );
    expect(row).toEqual({
      note_id: 'n1',
      parent_id: null,
      title: '',
      body: '',
      created_at: 0,
      updated_at: 0,
      deleted: 0,
    });
  });

  it('upgrades a v3 database and keeps its events', async () => {
    await runMigrations(db, migrations.slice(0, 3));
    await db.execute(
      'INSERT INTO events (event_id, title, start_at) VALUES (?, ?, ?)',
      ['e1', 'Dentist', 1000],
    );
    await runMigrations(db, migrations);
    const events = await db.query('SELECT event_id FROM events');
    expect(events).toHaveLength(1);
    expect(await db.query('SELECT * FROM notes')).toEqual([]);
  });
});
