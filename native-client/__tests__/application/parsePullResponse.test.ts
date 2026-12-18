import { parsePullResponse } from '@/application/sync/parsePullResponse';

describe('parsePullResponse', () => {
  it('maps snake_case rows to domain types and normalizes list_id', () => {
    const parsed = parsePullResponse({
      cursor: 5,
      tasks: [
        {
          task_id: 'tsk_a',
          list_id: '',
          title: 't',
          priority: 2,
          status: 'in_progress',
          updated_at: 3,
          deleted: 0,
          due_all_day: 1,
        },
      ],
    });
    expect(parsed.cursor).toBe(5);
    expect(parsed.tasks.rows[0]).toMatchObject({
      id: 'tsk_a',
      listId: null,
      priority: 2,
      status: 'in_progress',
      dueAllDay: true,
      deleted: false,
      updatedAt: 3,
      description: '',
    });
  });

  it('reads the event reminder flag, absent when the server omits it', () => {
    const row = { event_id: 'evt_a', title: 'e', start_at: 1000 };
    const parsed = parsePullResponse({
      events: [
        { ...row, remind: true },
        { ...row, event_id: 'evt_b', remind: 1 },
        { ...row, event_id: 'evt_c' },
        { ...row, event_id: 'evt_d', remind: false },
      ],
    });
    expect(parsed.events.rows.map(e => e.remind)).toEqual([
      true,
      true,
      undefined,
      false,
    ]);
  });

  it('treats absent or wrongly typed collections as empty', () => {
    const parsed = parsePullResponse({ tasks: 'x', lists: {}, events: null });
    expect(parsed.cursor).toBeNull();
    expect(parsed.tasks).toEqual({ rows: [], invalid: 0 });
    expect(parsed.lists).toEqual({ rows: [], invalid: 0 });
    expect(parsed.events).toEqual({ rows: [], invalid: 0 });
  });

  it('ignores a non-finite cursor', () => {
    expect(parsePullResponse({ cursor: 'abc' }).cursor).toBeNull();
    expect(parsePullResponse({ cursor: -1 }).cursor).toBeNull();
  });

  it('throws for a non-object body', () => {
    expect(() => parsePullResponse([])).toThrow(/pull response/i);
    expect(() => parsePullResponse(undefined)).toThrow(/pull response/i);
  });

  it('counts rows missing a required key as invalid', () => {
    const parsed = parsePullResponse({
      subtasks: [
        { subtask_id: 'sub_a' },
        { subtask_id: 'sub_b', task_id: 'tsk_a', title: 'x' },
      ],
      task_tags: [{ task_id: 'tsk_a' }],
    });
    expect(parsed.subtasks.rows).toHaveLength(1);
    expect(parsed.subtasks.invalid).toBe(1);
    expect(parsed.taskTags.invalid).toBe(1);
  });
});

describe('pulled notes', () => {
  const wire = (extra: Record<string, unknown> = {}) => ({
    user_id: 'u1',
    note_id: 'note_a',
    parent_id: null,
    title: 'T',
    body: 'texto',
    created_at: 5,
    updated_at: 9,
    deleted: false,
    ...extra,
  });

  it('reads valid rows, an empty title and a null parent', () => {
    const { notes } = parsePullResponse({
      notes: [
        wire(),
        wire({ note_id: 'note_b', title: '', parent_id: 'note_a' }),
      ],
    });
    expect(notes.invalid).toBe(0);
    expect(notes.rows).toEqual([
      {
        id: 'note_a',
        parentId: null,
        title: 'T',
        body: 'texto',
        createdAt: 5,
        updatedAt: 9,
        deleted: false,
      },
      expect.objectContaining({ id: 'note_b', title: '', parentId: 'note_a' }),
    ]);
  });

  it('counts a row without an id as invalid and treats an empty parent as none', () => {
    const { notes } = parsePullResponse({
      notes: [wire({ note_id: '' }), wire({ parent_id: '' })],
    });
    expect(notes.invalid).toBe(1);
    expect(notes.rows[0]!.parentId).toBeNull();
  });

  it('is empty when the server has no notes yet', () => {
    expect(parsePullResponse({}).notes).toEqual({ rows: [], invalid: 0 });
  });
});
