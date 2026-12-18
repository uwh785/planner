import type { SyncMeta } from './syncMeta';

/** A page of notes: Markdown text, optionally nested under another page. */
export interface Note extends SyncMeta {
  id: string;
  /** Null for a top-level page. May point at a page that is missing here. */
  parentId: string | null;
  /** May be empty: the page then shows as "Untitled". */
  title: string;
  body: string;
  /** Orders the pages; the server's value replaces it on pull. */
  createdAt: number;
}
