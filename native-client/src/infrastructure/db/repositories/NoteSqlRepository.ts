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

  delete(id: string) {
    return this.store.delete(id);
  }

  get(id: string) {
    return this.store.get(id);
  }

  list() {
    return this.store.select('', [], 'created_at, note_id');
  }
}
