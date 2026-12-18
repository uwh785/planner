import type {
  NotePatch,
  NoteRepository,
  NewNote,
} from '@/application/ports/repositories';
import { normalizeNote, type Note } from '@/domain';
import { noteFromRow, noteToRow } from '../mappers';
import type { NoteRow } from '../rows';
import type { RepoDeps } from './deps';
import { EntityStore } from './EntityStore';
import { notePayload } from './payloads';
import { merge } from './sqlHelpers';

export class NoteSqlRepository implements NoteRepository {
  private readonly store: EntityStore<Note, NoteRow>;

  constructor(private readonly deps: RepoDeps) {
    this.store = new EntityStore(
      deps.db,
      {
        entity: 'note',
        table: 'notes',
        idColumn: 'note_id',
        idOf: n => n.id,
        toRow: noteToRow,
        fromRow: noteFromRow,
        normalize: normalizeNote,
        payload: notePayload,
        deletePayload: () => ({}),
      },
      deps.outbox,
      deps.clock,
    );
  }

  create(input: NewNote) {
    return this.store.create(now => ({
      id: this.deps.ids.newId('note'),
      parentId: input.parentId ?? null,
      title: input.title ?? '',
      body: input.body ?? '',
      createdAt: now,
      updatedAt: now,
      deleted: false,
    }));
  }

  update(id: string, patch: NotePatch) {
    return this.store.update(id, current => merge(current, patch));
  }

  /** Deletes the page and every page below it, in one transaction. */
  delete(id: string) {
    return this.store.delete(id, {
      before: async (tx, root) => {
        // UNION (not UNION ALL) drops repeats, so a parent cycle ends the walk.
        const below = await tx.query<{ id: string }>(
          `WITH RECURSIVE below(id) AS (
             SELECT note_id FROM notes WHERE parent_id = ? AND deleted = 0
             UNION
             SELECT n.note_id FROM notes n JOIN below ON n.parent_id = below.id
             WHERE n.deleted = 0
           ) SELECT id FROM below WHERE id <> ? ORDER BY id`,
          [root.id, root.id],
        );
        for (const { id: childId } of below) {
          await this.store.deleteIn(tx, childId);
        }
      },
    });
  }

  get(id: string) {
    return this.store.get(id);
  }

  list() {
    return this.store.select('', [], 'created_at, note_id');
  }
}
