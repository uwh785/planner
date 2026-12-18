import { api } from './api.svelte.js';
import { descendantIds } from './notes.js';

// N holds the page summaries (no bodies) the sidebar shows.
export const N = $state({ items: [], loaded: false, failed: false });

let inflight = null;

export async function loadNotes({ force = false } = {}) {
  if (N.loaded && !force) return;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      N.items = (await api('/api/notes')) ?? [];
      N.loaded = true;
      N.failed = false;
    } catch {
      N.failed = true;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// createNote makes a blank page (under `parentId` when given) and adds it to
// the tree. It throws the API error so the caller can branch on `status`.
export async function createNote(parentId = null) {
  const created = await api('/api/notes', {
    method: 'POST',
    body: { title: '', body: '', parent_id: parentId }
  });
  N.items = [...N.items, summary(created)];
  return created;
}

// saveNote replaces a page's title, body and parent, then refreshes its row.
export async function saveNote(id, { title, body, parent_id }) {
  const saved = await api(`/api/notes/${id}`, {
    method: 'PUT',
    body: { title, body, parent_id }
  });
  N.items = N.items.map(n => (n.note_id === id ? summary(saved) : n));
  return saved;
}

// removeNote deletes a page; the server deletes its subpages too.
export async function removeNote(id) {
  const gone = descendantIds(N.items, id);
  gone.add(id);
  await api(`/api/notes/${id}`, { method: 'DELETE' });
  N.items = N.items.filter(n => !gone.has(n.note_id));
}

function summary(n) {
  return {
    user_id: n.user_id,
    note_id: n.note_id,
    parent_id: n.parent_id ?? null,
    title: n.title,
    created_at: n.created_at,
    updated_at: n.updated_at
  };
}

// noteErrorKey maps a failed create or save to its message.
export function noteErrorKey(status) {
  if (status === 409) return 'noteStorageLimit';
  if (status === 413) return 'noteTooLarge';
  if (status === 400) return 'noteInvalid';
  return 'noteSaveFailed';
}
