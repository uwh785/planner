import type {
  NotePatch,
  NoteRepository,
  NewNote,
} from '@/application/ports/repositories';
import type { SqlDatabase } from '@/application/ports/SqlDatabase';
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

  /**
   * Deletes the page and every page below it, in one transaction. The server
   * removes the subtree it knows by itself, so a synced subpage with nothing
   * pending is only tombstoned here: a delete by id would also remove a page
   * another device moved out of this one meanwhile. A subpage the server may
   * not place under this page (an unsent create or edit, or a page that was
   * never pushed) gets its own delete or is dropped.
   */
  delete(id: string) {
    return this.store.delete(id, {
      before: async (tx, root) => {
        const rootUnsent = (await this.pending(tx, root.id)).some(
          e => e.origin === 'create',
        );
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
          const entries = await this.pending(tx, childId);
          if (rootUnsent || entries.length > 0) {
            await this.store.deleteIn(tx, childId);
          } else {
            await tx.execute(
              'UPDATE notes SET deleted = 1, updated_at = ? WHERE note_id = ?',
              [this.deps.clock.now(), childId],
            );
          }
        }
      },
    });
  }

  private pending(tx: SqlDatabase, noteId: string) {
    return tx.query<{ origin: string }>(
      "SELECT origin FROM outbox WHERE entity = 'note' AND entity_id = ?",
      [noteId],
    );
  }

  get(id: string) {
    return this.store.get(id);
  }

  list() {
    return this.store.select('', [], 'created_at, note_id');
  }
}
