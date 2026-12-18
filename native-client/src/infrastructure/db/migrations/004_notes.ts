import type { Migration } from './runner';

/**
 * Pages of notes. `parent_id` has no foreign key: a pull may bring a child
 * before its parent, or one whose parent was deleted elsewhere.
 */
export const notes: Migration = {
  version: 4,
  name: 'notes',
  statements: [
    `CREATE TABLE notes (
      note_id    TEXT PRIMARY KEY,
      parent_id  TEXT,
      title      TEXT NOT NULL DEFAULT '',
      body       TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0,
      deleted    INTEGER NOT NULL DEFAULT 0
    )`,
    'CREATE INDEX idx_notes_created ON notes(created_at) WHERE deleted = 0',
  ],
};
