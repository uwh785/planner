import {
  ID_SHAPE,
  openTestWorld,
  outboxRows,
  outboxSummary,
  type TestWorld,
} from '../../helpers/testRepositories';

let w: TestWorld;
beforeEach(async () => {
  w = await openTestWorld();
});
afterEach(() => w.db.close());

describe('notes', () => {
  it('creates a blank page and one create upsert', async () => {
    const n = await w.notes.create({});
    expect(n).toMatchObject({
      title: '',
      body: '',
      parentId: null,
      createdAt: w.clock.current,
      updatedAt: w.clock.current,
      deleted: false,
    });
    expect(n.id).toMatch(/^note_[0-9a-f]{16}$/);
    expect(await w.notes.get(n.id)).toEqual(n);
    const [entry] = await outboxRows(w.db);
    expect(entry).toMatchObject({
      entity: 'note',
      op: 'upsert',
      entity_id: n.id,
      origin: 'create',
    });
    expect(JSON.parse(entry!.payload)).toEqual({
      title: '',
      body: '',
      parent_id: null,
    });
  });

  it('keeps one create entry when a pending page is edited', async () => {
    const n = await w.notes.create({ title: 'a' });
    w.clock.tick();
    const saved = await w.notes.update(n.id, { title: 'b', body: 'x' });
    expect(saved).toMatchObject({
      title: 'b',
      body: 'x',
      createdAt: n.createdAt,
    });
    expect(saved!.updatedAt).toBe(w.clock.current);
    const rows = await outboxRows(w.db);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ origin: 'create' });
    expect(JSON.parse(rows[0]!.payload)).toEqual({
      title: 'b',
      body: 'x',
      parent_id: null,
    });
  });

  it('queues an update once the create was pushed', async () => {
    const n = await w.notes.create({});
    await w.db.execute('DELETE FROM outbox');
    await w.notes.update(n.id, { title: 'T' });
    const [entry] = await outboxRows(w.db);
    expect(entry).toMatchObject({ op: 'upsert', origin: 'update' });
  });

  it('moves a page under another and back to the top', async () => {
    const a = await w.notes.create({});
    const b = await w.notes.create({});
    expect((await w.notes.update(b.id, { parentId: a.id }))!.parentId).toBe(
      a.id,
    );
    expect(
      (await w.notes.update(b.id, { parentId: null }))!.parentId,
    ).toBeNull();
  });

  it('lists live pages by creation, and hides deleted ones', async () => {
    const a = await w.notes.create({ title: 'a' });
    w.clock.tick();
    const b = await w.notes.create({ title: 'b' });
    expect((await w.notes.list()).map(n => n.id)).toEqual([a.id, b.id]);
    expect(await w.notes.delete(a.id)).toBe(true);
    expect(await w.notes.get(a.id)).toBeNull();
    expect((await w.notes.list()).map(n => n.id)).toEqual([b.id]);
  });

  it('returns null when updating a missing page', async () => {
    expect(await w.notes.update('nope', { title: 'x' })).toBeNull();
    expect(await outboxSummary(w.db)).toEqual([]);
  });

  it('matches the shared id shape', async () => {
    expect((await w.notes.create({})).id).toMatch(ID_SHAPE);
  });
});

describe('deleting a page', () => {
  it('drops pages the server never saw, with their entries', async () => {
    const a = await w.notes.create({});
    const a1 = await w.notes.create({ parentId: a.id });
    await w.notes.create({ parentId: a1.id });
    await w.notes.create({ parentId: a.id });
    expect(await w.notes.delete(a.id)).toBe(true);
    expect(await w.notes.list()).toEqual([]);
    expect(await outboxSummary(w.db)).toEqual([]);
    expect(await w.db.query('SELECT * FROM notes')).toEqual([]);
  });

  it('queues one delete for a synced page and quietly tombstones its synced subpages', async () => {
    const a = await w.notes.create({});
    const a1 = await w.notes.create({ parentId: a.id });
    const other = await w.notes.create({});
    await w.db.execute('DELETE FROM outbox');
    w.clock.tick();
    await w.notes.delete(a.id);
    expect((await w.notes.list()).map(x => x.id)).toEqual([other.id]);
    // The server removes the subtree itself; a delete by id for a subpage
    // would also remove one another device moved out meanwhile.
    expect(await outboxSummary(w.db)).toEqual([`note:delete:${a.id}`]);
    const rows = await w.db.query<{ deleted: number }>(
      'SELECT deleted FROM notes WHERE note_id IN (?, ?)',
      [a.id, a1.id],
    );
    expect(rows.map(r => r.deleted)).toEqual([1, 1]);
  });

  it('queues a delete for a subpage that has a pending edit', async () => {
    const a = await w.notes.create({});
    const a1 = await w.notes.create({ parentId: a.id });
    await w.db.execute('DELETE FROM outbox');
    await w.notes.update(a1.id, { title: 'edited' });
    await w.notes.delete(a.id);
    expect((await outboxSummary(w.db)).sort()).toEqual(
      [`note:delete:${a.id}`, `note:delete:${a1.id}`].sort(),
    );
  });

  it('queues a delete for a synced subpage when the page itself was never pushed', async () => {
    const a1 = await w.notes.create({});
    await w.db.execute('DELETE FROM outbox');
    const a = await w.notes.create({});
    await w.notes.update(a1.id, { parentId: a.id }); // pending move under a
    await w.db.execute(
      "UPDATE outbox SET origin = 'update' WHERE entity_id = ?",
      [a1.id],
    );
    await w.notes.delete(a.id);
    expect(await outboxSummary(w.db)).toEqual([`note:delete:${a1.id}`]);
  });

  it('does not loop on a parent cycle in local data', async () => {
    const a = await w.notes.create({});
    const b = await w.notes.create({ parentId: a.id });
    await w.db.execute('UPDATE notes SET parent_id = ? WHERE note_id = ?', [
      b.id,
      a.id,
    ]);
    expect(await w.notes.delete(a.id)).toBe(true);
    expect(await w.notes.list()).toEqual([]);
  });
});
