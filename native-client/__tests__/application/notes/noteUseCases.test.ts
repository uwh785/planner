import { NotFoundError } from '@/domain';
import {
  flushAsync,
  openPlannerWorld,
  type PlannerWorld,
} from '../../helpers/plannerWorld';
import { outboxSummary } from '../../helpers/testRepositories';

let w: PlannerWorld;
beforeEach(async () => {
  w = await openPlannerWorld();
});
afterEach(() => w.db.close());

describe('NoteUseCases', () => {
  it('creates a blank page, top level or under a parent, without a notice', async () => {
    const a = await w.planner.notes.create();
    expect(a).toMatchObject({ title: '', body: '', parentId: null });
    const b = await w.planner.notes.create(a.id);
    expect(b.parentId).toBe(a.id);
    await flushAsync();
    expect(w.planner.notices.getSnapshot()).toBeNull();
  });

  it('saves a patch and refuses a missing page', async () => {
    const a = await w.planner.notes.create();
    expect(
      await w.planner.notes.save(a.id, { title: 'Hi', body: 'x' }),
    ).toMatchObject({
      title: 'Hi',
      body: 'x',
    });
    await expect(
      w.planner.notes.save('nope', { title: 'x' }),
    ).rejects.toMatchObject({
      name: 'NotFoundError',
      entity: 'note',
    });
    await expect(w.planner.notes.save('nope', {})).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('removes a page with its subpages', async () => {
    const a = await w.planner.notes.create();
    await w.planner.notes.create(a.id);
    await w.planner.notes.remove(a.id);
    expect(await w.notes.list()).toEqual([]);
    expect(await outboxSummary(w.db)).toEqual([]);
  });

  it('removing a missing page does nothing', async () => {
    await expect(w.planner.notes.remove('nope')).resolves.toBeUndefined();
  });
});
