import { NotFoundError, type Note } from '@/domain';
import type { NotePatch, NoteRepository } from '../ports/repositories';

/**
 * Create, edit and delete pages. Silent on purpose: a page autosaves as the
 * user types, and a notice for every save would be noise.
 */
export class NoteUseCases {
  constructor(private readonly notes: NoteRepository) {}

  /** A blank page, top level or under `parentId`. */
  create(parentId: string | null = null): Promise<Note> {
    return this.notes.create({ parentId });
  }

  async save(id: string, patch: NotePatch): Promise<Note> {
    const saved = await this.notes.update(id, patch);
    if (saved === null) {
      throw new NotFoundError('Note not found', 'note');
    }
    return saved;
  }

  /** The page and its subpages. A page that is already gone is not an error. */
  async remove(id: string): Promise<void> {
    await this.notes.delete(id);
  }
}
