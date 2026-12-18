# Notes Mobile Client Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offline-first notes in the Android app: a page tree and a page editor modeled on the AppFlowy mobile flow, synced through the existing outbox and pull.

**Architecture:** A new synced entity `note` follows the `event` pattern end to end: domain type and `normalizeNote`, SQLite migration 004, `NoteSqlRepository` over `EntityStore`, payload and pull parsing, `RemoteChangesApplier` entry, `NoteUseCases`. The tree logic is a TypeScript port of `web/src/lib/notes.js`. UI is a sixth tab "Notes" (tree) plus a `NoteEdit` stack screen with debounced autosave.

**Tech Stack:** React Native 0.88, TypeScript, SQLite via the `SqlDatabase` port, Jest (`NodeSqliteDatabase` in memory for repository tests).

**Spec:** `docs/superpowers/specs/2026-12-18-notes-design.md`. Backend contract: `backend/pkg/app/notes.go`, `backend/pkg/app/sync_push.go`. Web reference: `web/src/lib/notes.js`, `web/src/routes/notes/`.

## Global Constraints

- Note fields: `note_id`, `parent_id` (nullable, no foreign key anywhere), `title` (trimmed, 0 to 200 characters, may be empty), `body` (0 to 20 000 characters, Markdown text), `created_at`, `updated_at`, `deleted`. Counted in characters, NUL rejected, `note_id` and `parent_id` at most 64 characters, a page may not be its own parent.
- Free plan: 20 active pages, Pro unlimited, storage ceiling 2000. The server enforces; the app only displays usage and the 402 outcome from the existing push handling.
- Id prefix for new notes: `note` (backend uses `genID("note")`); add it to `IdPrefix`.
- Pull sends full bodies, push sends `{title, body, parent_id}` (snake_case) as the upsert `data`; server stamps `created_at` and `updated_at`.
- Deleting a page deletes its subpages; the server cascades, the app tombstones the whole subtree locally.
- Parent cycles and orphans can arrive from other clients: the tree must tolerate both (cycle members become roots, the link is cut).
- Spanish default, English second, voseo in Spanish; keys added to both `es.ts` and `en.ts`.
- No trash, no search, no block editor, no new dependency.
- Work on `main`, commit and push, no branches. Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Pull brings a note whose parent is missing, itself, or in a cycle: the tree shows it as a root and never loops.
- Delete a page with subpages that were never pushed: no outbox entry survives for any of them, and no row is left live.
- Edit a page while its create is still pending: one upsert entry, still `origin: create`.
- Typing quickly then leaving the screen: the last text is saved, not the one from 800 ms earlier.
- A 20 000-character body pulled from the server round-trips through SQLite unchanged and the editor opens it.

---

### Task 1: Domain, migration, repository

**Files:**
- Create: `native-client/src/domain/note.ts`, `native-client/src/infrastructure/db/migrations/004_notes.ts`, `native-client/src/infrastructure/db/repositories/NoteSqlRepository.ts`
- Modify: `native-client/src/domain/validation.ts`, `domain/index.ts`, `infrastructure/db/migrations/index.ts`, `infrastructure/db/rows.ts`, `infrastructure/db/mappers.ts`, `infrastructure/db/repositories/payloads.ts`, `infrastructure/db/repositories/createRepositories.ts`, `application/ports/repositories.ts`, `application/ports/OutboxRepository.ts` (`OutboxEntity` gains `'note'`), `application/ports/IdGenerator.ts` (`IdPrefix` gains `'note'`), `NotFoundError.entity` union in `validation.ts`
- Test: `native-client/__tests__/domain/note.test.ts`, `native-client/__tests__/infrastructure/db/migration004.test.ts`, `native-client/__tests__/infrastructure/repositories/notes.test.ts`

**Interfaces:**
- Produces: `interface Note extends SyncMeta { id: string; parentId: string | null; title: string; body: string; createdAt: number }`
- Produces: `normalizeNote(n: Note): Note` throwing `ValidationError` (same detail shape as `normalizeEvent`)
- Produces: `NewNote = { title?: string; body?: string; parentId?: string | null }`, `NotePatch = Partial<NewNote>`, `interface NoteRepository extends Repository<Note, NewNote, NotePatch> { list(): Promise<Note[]> }` where `list()` returns live notes ordered `created_at, note_id`
- Produces: `notePayload(n: Note)` returning `{ title, body, parent_id }`
- Produces: `Repositories.notes`

- [ ] **Step 1: Write failing tests.** `note.test.ts`: `normalizeNote` trims the title, accepts empty title and empty body, rejects a title of 201 characters, a body of 20 001, a NUL in either, a note whose `parentId` equals its `id`, and turns `parentId: ''` into `null`. `migration004.test.ts` (copy `migration003.test.ts`): `notes` table has the columns above, `idx_notes_user`-style index on `created_at` where `deleted = 0`, running all migrations twice from a database at version 3 keeps existing rows. `notes.test.ts` (copy the `mutations.test.ts` style): create makes a row and one upsert entry `note:upsert:<id>` with origin `create` and payload `{title, body, parent_id}`; update on a pending create keeps one entry and origin `create`; update after the entry was cleared queues an `update`; `list()` order; `get` of a deleted note is null; ids match `/^note_[0-9a-f]{16}$/`.
- [ ] **Step 2: Run** `cd native-client && npx jest __tests__/domain/note.test.ts __tests__/infrastructure -t note` — expect FAIL (missing modules).
- [ ] **Step 3: Implement** the files above. Migration 004 creates `notes (note_id TEXT PRIMARY KEY, parent_id TEXT, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0)` and an index on `created_at WHERE deleted = 0`. `NoteSqlRepository` mirrors `EventSqlRepository` with `deletePayload: () => ({})`; `create` sets `createdAt: now`; `update` uses `merge` and never changes `createdAt`.
- [ ] **Step 4: Run** the same command plus `npx tsc --noEmit` — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): add the note entity, migration and repository`.

### Task 2: Subtree delete and cycle-safe tree

**Files:**
- Create: `native-client/src/application/notes/tree.ts`
- Modify: `native-client/src/infrastructure/db/repositories/NoteSqlRepository.ts` (`delete`)
- Test: `native-client/__tests__/application/notes/tree.test.ts`, extend `notes.test.ts`

**Interfaces:**
- Produces (port of `web/src/lib/notes.js`, same behavior, same six cases as `web/tests/unit/notes.test.js`): `buildTree(notes: readonly Pick<Note,'id'|'parentId'>[])`, `descendantIds(notes, id): Set<string>`, `visibleRows(roots, expanded: Record<string, boolean>)`, `pickerRows(notes, excludeId)`. Generic over notes that also carry `title`; rows are `{ note, depth, hasChildren, open }`.
- Consumes: `NoteRepository.delete(id): Promise<boolean>` now deletes the page and every descendant.

- [ ] **Step 1: Write failing tests.** `tree.test.ts`: the six cases of the web unit test, translated (roots by `createdAt` order, nested depth, orphan becomes root, self-parent becomes root, a two-note cycle yields two roots with no `children` cycle, `pickerRows` excludes the page and its descendants). `notes.test.ts`: deleting a parent with two children (one of them with a child) tombstones all four rows and, when all four had pending `create` entries, leaves the outbox empty; when the parent was already synced (no entry) it queues one `delete` per page; a cycle in local data does not loop.
- [ ] **Step 2: Run** `npx jest __tests__/application/notes __tests__/infrastructure/repositories/notes.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `tree.ts` by porting the web file (keep the cycle-cutting). `NoteSqlRepository.delete` collects descendants with a `WITH RECURSIVE ... UNION` query inside the transaction (`EntityStore.delete` hooks: `before` runs the collection; delete the descendants first through `store.delete`-equivalent calls on the same `tx`, so each gets its own outbox `delete` or drop). If `EntityStore.delete` cannot be called on a held transaction, add a `deleteIn(tx, id)` beside `updateIn` and use it for both.
- [ ] **Step 4: Run** the same command — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): delete note subtrees and build the page tree`.

### Task 3: Sync, plan usage, use cases

**Files:**
- Modify: `native-client/src/application/sync/parsePullResponse.ts` (`notes: Parsed<Note>`), `infrastructure/db/repositories/RemoteChangesApplier.ts`, `domain/plan.ts` (`'notes'` in `PlanResource`, `PLAN_RESOURCES`, `parsePlan` reading `usage.notes` and `limits.max_notes`), `application/planner/createPlanner.ts` (`notes: NoteUseCases`, `PlannerSource` gains `notes`), `application/container.ts`, `infrastructure/composition/devSyncSmoke.ts` if it lists entities, `presentation/components/organisms/PlanUsage.tsx`, `presentation/errorMessages.ts` (`title` is already mapped; add `NOT_FOUND.note`)
- Create: `native-client/src/application/notes/NoteUseCases.ts`
- Test: extend `parsePullResponse.test.ts`, `applyRemoteChanges.test.ts`, `payloadContract.test.ts`, `__tests__/helpers/backendContract.ts` if it mirrors backend entities; create `__tests__/application/notes/noteUseCases.test.ts`

**Interfaces:**
- Produces: `NoteUseCases` with `create(parentId?: string | null): Promise<Note>` (blank page: empty title and body), `save(id: string, patch: NotePatch): Promise<Note>` (throws `NotFoundError('Note not found','note')`), `remove(id: string): Promise<void>`. It announces nothing: autosave must stay silent. Constructed as `new NoteUseCases(source.notes)`.
- Consumes: `Repositories.notes` from Task 1.

- [ ] **Step 1: Write failing tests.** Pull parsing: a `notes` array with a valid row, a row without `note_id` (counted invalid), a row with `parent_id: null`; a note with an empty title is valid. Applier: a pulled note upserts into `notes`, a note with a pending outbox entry is skipped, a pulled `deleted: true` note becomes a tombstone, a 20 000-character body survives. Payload contract: `notePayload` equals the keys the backend decodes (`title`, `body`, `parent_id`). Use cases: `create` yields blank page and one entry; `save` on a missing id throws `NotFoundError` with `entity: 'note'`; `remove` of a parent removes children. `parsePlan`: `usage.notes: 3`, `limits.max_notes: 20` become the `notes` line; absent keys give `UNLIMITED`/0.
- [ ] **Step 2: Run** `npx jest __tests__/application __tests__/infrastructure` — expect FAIL.
- [ ] **Step 3: Implement.** The client already halves a push batch the server refuses as too large (`SyncEngine`, 413 path), so no new splitting code is needed; confirm by reading that path and note the result in the commit message. The server treats a delete of an absent row as done (`sync_push.go`, `RowAbsent`), so queued descendant deletes after a server cascade are safe.
- [ ] **Step 4: Run** the same command plus `npx tsc --noEmit` — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): sync notes and show their plan usage`.

### Task 4: Tree screen and tab

**Files:**
- Create: `native-client/src/presentation/screens/NotesScreen.tsx`, `native-client/src/presentation/components/organisms/NotesTree.tsx`, `native-client/src/presentation/components/molecules/NoteRow.tsx`
- Modify: `application/planner/PlannerQueries.ts` (`watchNotes(): LiveQuery<{ notes: Note[] }>` like `watchEvents`), `presentation/navigation/routes.ts` (`Notes: undefined` tab, `NoteEdit: { noteId: string }` stack route), `SignedInNavigator.tsx`, `TabBar.tsx` (icon `NotebookText` from the icon atoms file, label `navNotes`; six items must still fit a 360 dp phone, lower `MAX_LABEL_SCALE` only if the test below shows clipping), `presentation/components/atoms/icons.ts`, `application/i18n/messages/es.ts`, `en.ts`
- Test: `native-client/__tests__/presentation/notesScreen.test.tsx`, extend `navigation.test.tsx`

**Interfaces:**
- Consumes: `buildTree`, `visibleRows`, `Planner.notes`, `Planner.queries.watchNotes`, `Planner.events`-style screen container pattern from `CalendarScreen`.
- Produces: i18n keys `navNotes, notesTitle, notesNewPage, notesNewSubpage, notesUntitled, notesEmptyTitle, notesEmptyHint, notesExpand, notesCollapse, notesLoadError` in both languages (copy the wording from the web keys of the same names).

- [ ] **Step 1: Write failing tests.** Screen: with no notes it shows the empty state and a "new page" action; with a parent and a child it shows the parent, hides the child until the chevron is pressed, then shows it indented; an untitled page shows "Sin título"; pressing "+" calls `notes.create(null)` and navigates to `NoteEdit` with the new id; the per-row "+" creates under that row and expands it; pressing a row navigates to `NoteEdit`. Navigation: the tab bar has a "Notas" item that opens the screen.
- [ ] **Step 2: Run** `npx jest __tests__/presentation/notesScreen.test.tsx __tests__/presentation/navigation.test.tsx` — expect FAIL.
- [ ] **Step 3: Implement** the screen as a container (live query, handlers) over a presentational `NotesTree` (rows, no hooks into the planner), matching the style of `ListsScreen`/`ListsView`. Row targets at least 44 dp, chevron and "+" have accessibility labels from the i18n keys. When `notes.create` fails show the error through `InlineMessage` with `errorSentence`; the 402 limit case arrives later through sync, as for tasks.
- [ ] **Step 4: Run** the same command plus `npx tsc --noEmit` and `npm run lint` — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): add the notes tab with the page tree`.

### Task 5: Page editor with autosave

**Files:**
- Create: `native-client/src/presentation/screens/NoteEditScreen.tsx`, `native-client/src/presentation/hooks/useAutosave.ts`
- Modify: `SignedInNavigator.tsx` (register `NoteEdit`), i18n files
- Test: `native-client/__tests__/presentation/noteEditScreen.test.tsx`, `native-client/__tests__/presentation/useAutosave.test.tsx`

**Interfaces:**
- Produces: `useAutosave<T>(value: T, save: (value: T) => Promise<void>, delayMs = 800): { status: 'saved' | 'saving' | 'error'; flush(): Promise<void>; retry(): Promise<void>; touch(): void }`. `touch` marks the value dirty and restarts the timer; a failed save keeps the value dirty; `flush` saves now if dirty. The latest value is read at save time, not captured at `touch`.
- Produces: i18n keys `notesTitlePlaceholder, notesBodyPlaceholder, notesSaving, notesSaved, notesSaveError, notesRetry, notesMoveTo, notesRoot, notesDelete, notesDeleteConfirm, notesDeleteYes, notesNotFound, notesBack`.
- Consumes: `Planner.notes.save/remove`, `pickerRows`, `descendantIds`.

- [ ] **Step 1: Write failing tests.** `useAutosave` (fake timers): one save after the delay following several `touch` calls, saving the last value; `flush` saves immediately; a rejecting save sets `error`, keeps the value dirty, and `retry` saves again. Screen: opens with big bold title input (placeholder "Sin título") and a body input, keyboard focus on the title when the page is blank; typing then unmounting saves the typed text (Review Focus 4); the "⋯" menu offers "Mover a" (a picker listing "Primer nivel" and `pickerRows` without the page and its descendants) and "Borrar" with a second confirm step; deleting returns to the tree; an unknown id shows `notesNotFound` with a back action; the status line shows Guardando/Guardado/error with Reintentar.
- [ ] **Step 2: Run** `npx jest __tests__/presentation/useAutosave.test.tsx __tests__/presentation/noteEditScreen.test.tsx` — expect FAIL.
- [ ] **Step 3: Implement.** Follow the AppFlowy mobile flow: back arrow top-left, "⋯" top-right, large bold title (28 sp, `maxLength` 200, multiline off), borderless multiline body (`maxLength` 20 000). Title and body state seed once from the loaded note; later pulls do not overwrite text being typed. Flush on unmount and on app background (use the existing `AppLifecycle` pattern from `useFlushCompletionOnLeave`). Android back also flushes. No discard guard: nothing is lost by leaving.
- [ ] **Step 4: Run** the same command, then the full suite `npm test`, `npx tsc --noEmit`, `npm run lint` — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): add the note editor with autosave`.

### Task 6: Emulator check and release

**Files:** none (verification) and `docs/superpowers/specs/2026-12-18-notes-design.md` (mark the mobile part done).

- [ ] **Step 1:** Start Postgres and the backend with the repo's local recipe, install the debug build on the running `emulator-5554`, sign in with a fresh account, create a page, a subpage, type text, go to the web at `localhost:5173/notes` with the same account and confirm both appear after a sync.
- [ ] **Step 2:** Turn the emulator offline, edit a page, delete another, turn it back on, confirm the web shows the edit and the deletion.
- [ ] **Step 3:** Build the phone APK with the existing release recipe and report its size. Do not run the production migration or deploy without the user's go-ahead.
- [ ] **Step 4: Commit and push** `docs: mark the notes mobile client done`.
