# M5e Sync Attention View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user see parked (blocked/rejected) outbox changes, retry or discard them, and stop one bad change from rejecting a whole batch.

**Architecture:** The engine bisects a batch refused with HTTP 400. A persisted "full pull requested" marker makes the next pull use `since=0`. A new `AttentionRepository` groups parked entries by element and implements retry/discard; a new stack screen shows them.

**Tech Stack:** React Native 0.88, TypeScript, op-sqlite (`node:sqlite` in Jest), React Navigation 7, Jest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-m5e-sync-attention-design.md`

## Global Constraints

- All paths below are relative to `native-client/`. Work on `main`, no branches; commit and `git push origin main` at the end of each task.
- TDD: see the test fail before implementing. `npm run typecheck`, `npm run lint` and `npm test` are clean before every commit.
- `presentation` never imports `infrastructure`.
- Every user-visible string goes through `t(key)`, with keys in both `src/application/i18n/messages/es.ts` and `en.ts`.
- WCAG 2.1 AA, 48dp touch targets (`minTouch`), tokens only from `src/presentation/theme.ts`, state never by color alone.
- No backend changes; no edits to shipped migrations (none is needed: `sync_state` is key/value).
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Every request answers 400 (broken proxy): the run must stop and back off, not park the whole queue one by one (Task 1).
- Discard while a pull is in flight: the in-flight pull must not clear the marker (Task 2).
- Discard of an element whose pending create was already reaching the server: it must come back on the next pull (Task 3).
- The engine parks an entry while the screen is open: the list must update (Task 5).
- A failing retry or discard write: the user sees an error, no unhandled rejection (Task 5).

---

### Task 1: Isolate the bad change on HTTP 400

**Files:** Modify `src/application/sync/SyncEngine.ts` (`push`, `parkBatch`); Test `__tests__/application/sync/syncEngine.test.ts`.

**Interfaces:** Produces `export const MAX_UNPROVEN_REFUSALS = 3` in `pushBatch.ts`. No public signature changes.

Rules:
- 400 or 413 with `batch.length > 1`: `size = Math.floor(batch.length / 2)`, resend.
- 400 or 413 with `batch.length === 1`: park it `rejected` (reasons as today), reset `size` to `MAX_PUSH_CHANGES`.
- Count single parks by 400 since the last successful push request in this run. When a further single 400 arrives with the count already at `MAX_UNPROVEN_REFUSALS`, do not park: rethrow (normal backoff). 413 does not count.

- [ ] **Step 1: Write failing tests**, replacing `parks the batch as rejected once on a whole-batch 400...`. Add to `FakeSyncServer` nothing; use `server.failNext` replaced by a persistent wrapper local to the test, or add `refuse: (changes: WireChange[]) => Error | null` to the fake.

```ts
it('isolates the one change a 400 is about and sends the rest', async () => {
  for (const title of ['a', 'bad', 'c', 'd']) await w.tasks.create({ title });
  server.refuse = changes =>
    changes.some(c => c.data.title === 'bad') ? new HttpError(400, 'nope') : null;
  await makeEngine().sync();
  const rows = await outboxRows(w.db);
  expect(rows).toHaveLength(1);
  expect(rows[0]!.status).toBe('rejected');
  expect(rows[0]!.last_error).toContain('400');
  expect(logs.join()).not.toContain('bad');
});

it('backs off instead of parking everything when every request is refused', async () => {
  for (let i = 0; i < 10; i++) await w.tasks.create({ title: `t${i}` });
  server.refuse = () => new HttpError(400, 'proxy');
  const engine = makeEngine();
  await engine.sync();
  const rows = await outboxRows(w.db);
  expect(rows.filter(r => r.status === 'rejected')).toHaveLength(3);
  expect(rows.filter(r => r.status === 'pending')).toHaveLength(7);
  expect(engine.status.getSnapshot().phase).toBe('error');
  expect(engine.nextRetryAt).not.toBeNull();
});
```

- [ ] **Step 2:** `npx jest __tests__/application/sync/syncEngine.test.ts` → the two new tests FAIL.
- [ ] **Step 3:** Implement the rules (replace `parkBatch` with a single-entry park).
- [ ] **Step 4:** Same command, then `npm test` → PASS.
- [ ] **Step 5:** Commit `fix(native-client): isolate the refused change instead of parking the batch`, push.

### Task 2: Persisted full-pull request

**Files:** Modify `src/application/ports/SyncStateRepository.ts`, `src/application/ports/RemoteChanges.ts`, `src/infrastructure/db/repositories/SyncStateSqlRepository.ts`, `RemoteChangesApplier.ts`, `src/application/sync/SyncEngine.ts` (`pull`); Test `__tests__/application/sync/syncEngine.test.ts`, `__tests__/infrastructure/repositories/fullPull.test.ts` (new).

**Interfaces:**
- `SyncStateRepository.getFullPullRequest(): Promise<number>` — 0 when none.
- `export async function requestFullPull(tx: SqlDatabase): Promise<void>` in `SyncStateSqlRepository.ts` — increments key `full_pull` (used inside the discard transaction, Task 3).
- `ApplyRemoteChanges.applyRemoteChanges(response: unknown, fullPullRequest?: number)` — when `fullPullRequest > 0` and the stored value still equals it, set it to 0 in the same transaction as the rows and cursor.
- Engine: read the request before the GET; `since = request > 0 ? 0 : cursor`; pass `request` to the applier.

- [ ] **Step 1: Failing tests**

```ts
it('pulls everything once after a full pull is requested', async () => {
  await w.syncState.setCursor(500);
  await requestFullPull(w.db);
  const engine = makeEngine();
  await engine.sync();
  await engine.sync();
  expect(server.pulls).toEqual(['/api/sync?since=0', '/api/sync?since=100']);
});

it('keeps a request made while a pull was in flight', async () => {
  await requestFullPull(w.db);
  let once = true;
  server.beforeAnswer = async () => {
    if (once) { once = false; await requestFullPull(w.db); }
  };
  await makeEngine().sync();
  expect(await w.syncState.getFullPullRequest()).toBeGreaterThan(0);
});

it('keeps the request when the pull fails', async () => {
  await requestFullPull(w.db);
  server.failNext = () => new NetworkError('down');
  await makeEngine().sync();
  expect(await w.syncState.getFullPullRequest()).toBe(1);
});
```

(`beforeAnswer` also runs for pushes; with an empty outbox the only request is the GET.)

- [ ] **Step 2:** Run both files → FAIL (`requestFullPull` missing).
- [ ] **Step 3:** Implement per Interfaces; update any fake `SyncStateRepository` that typecheck reports.
- [ ] **Step 4:** `npm run typecheck && npm test` → PASS.
- [ ] **Step 5:** Commit `feat(native-client): let a local action request a full pull`, push.

### Task 3: Attention repository (list, retry, discard)

**Files:** Create `src/application/ports/AttentionRepository.ts`, `src/infrastructure/db/repositories/AttentionSqlRepository.ts`; Modify `createRepositories.ts`, `src/application/container.ts` (`attention: AttentionRepository`); Test `__tests__/infrastructure/repositories/attention.test.ts`.

**Interfaces:**

```ts
export interface ElementRef { entity: OutboxEntity; entityId: string }
export interface ParkedElement extends ElementRef {
  /** From the local row, tombstoned ones included; null if there is none. */
  name: string | null;
  /** Ops of the parked entries, in id order, without repeats. */
  ops: OutboxOp[];
  /** `rejected` if any parked entry is, else `blocked`. */
  status: ParkedStatus;
  /** lastError of the oldest parked entry. */
  error: string | null;
  /** An upsert of it still has origin `create`. */
  neverPushed: boolean;
}
export interface AttentionRepository {
  list(): Promise<ParkedElement[]>;               // ordered by oldest parked entry id
  retry(ref?: ElementRef): Promise<void>;         // parked → pending, attempts 0; no ref = all
  discard(ref: ElementRef): Promise<void>;
}
```

- Constructor takes the shared (notifying) database plus the `taskLists`, `tasks`, `subtasks`, `tags`, `classSessions`, `events` repositories, so retry and discard wake the scheduler and the screens.
- Names: list/tag `name`; task/subtask/event `title`; class `subject`; `task_tag` `"<task title> · <tag name>"`.
- `discard`, never pushed: call that repository's existing `delete(id)` (`task_tag`: `tags.removeFromTask(taskId, tagId)`), which already handles dependents.
- `discard`, known to the server: delete every outbox entry of the element (parked and pending).
- `discard`, both cases: `requestFullPull`. For the known case it is in the same transaction as the entry removal. In the never-pushed case request it before the delete (a crash in between costs only an extra pull).

- [ ] **Step 1: Failing tests** (park with `w.outbox.park(id, status, msg)`):

```ts
it('groups parked entries by element and names it even when deleted', async () => { /* a known task (markSent its create), start + pause, then park both: one element, ops ['start','pause'], status 'rejected' if one is, name = title, neverPushed false; after tasks.delete + park of the delete entry, name is still the title */ });
it('retry returns only that element to pending, keeping ids', async () => { /* two parked tasks; retry(first) → first pending with attempts 0, second still parked, same entry ids */ });
it('retry without a ref revives everything and notifies', async () => { /* w.changes.subscribe spy called */ });
it('discarding a known element drops all its entries and requests a full pull', async () => { /* parked upsert + pending timer op → outbox empty for it, row kept, getFullPullRequest() > 0, next applyRemoteChanges overwrites the row */ });
it('discarding a never pushed task removes it with its subtasks', async () => { /* rows gone from tasks and subtasks, outbox empty, full pull requested */ });
it('discarding a never pushed list leaves its tasks without a list', async () => {});
it('discarding a never pushed tag removes its links', async () => {});
it('discarding a parked delete lets the next pull restore the row', async () => { /* pull body with the task, deleted false → tasks.get(id) not null */ });
it('a never pushed element reappears if the server had it after all', async () => { /* discard, then apply a full pull containing it → present */ });
```

Each comment is the arrange/act/assert to write out in full.

- [ ] **Step 2:** `npx jest attention` → FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit `feat(native-client): list, retry and discard parked changes`, push.

### Task 4: Planner use cases and sync-now

**Files:** Create `src/application/planner/AttentionUseCases.ts`; Modify `createPlanner.ts` (`PlannerSource` gains `attention`; `Planner.attention`), `PlannerQueries.ts`, `src/application/sync/SyncStatus.ts`, `SyncScheduler.ts`, `SyncCoordinator.ts`; Test `__tests__/application/planner/attentionUseCases.test.ts`, `__tests__/application/sync/` (scheduler and coordinator files).

**Interfaces:**
- `PlannerQueries.watchAttention(): LiveQuery<ParkedElement[]>`
- `class AttentionUseCases { retry(ref: ElementRef): Promise<void>; retryAll(): Promise<void>; discard(ref: ElementRef): Promise<void> }` — repository errors propagate.
- `SyncScheduler.syncNow(): void` — refreshes counts and runs at once (still not while offline or paused).
- `SyncStatusSource.syncNow?(): void`, implemented by `SyncCoordinator` (no-op when nothing runs).

- [ ] **Step 1: Failing tests:** `retry` and `retryAll` revive entries; `syncNow` calls `engine.sync` without advancing the fake timer; `syncNow` while offline does not call it; coordinator `syncNow` with nobody signed in does not throw.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run typecheck && npm test` → PASS.
- [ ] **Step 5:** Commit `feat(native-client): add attention use cases and immediate sync`, push.

### Task 5: Screen and entry point

**Files:** Create `src/presentation/screens/SyncAttentionScreen.tsx`, `src/presentation/components/organisms/AttentionView.tsx`, `src/presentation/format/attentionModel.ts`; Modify `navigation/routes.ts` (`SyncAttention: undefined`), `SignedInNavigator.tsx`, `screens/SyncStatusLine.tsx` (prop `onOpen?: () => void`), `components/molecules/StatusLine.tsx` (prop `onPress?`), `PanelScreen.tsx`, `ConfigScreen.tsx`, `syncContext.tsx` (`useSyncNow(): () => void`), message catalogs; Test `__tests__/presentation/syncAttention.test.tsx`.

**Interfaces:** Consumes Task 4. The status line is a button only when `blockedCount + rejectedCount > 0` and phase is not `paused`.

Behavior:
- Row: kind, name (or `attentionUnnamed`), actions, status word, explanation, server message as secondary text, buttons Retry and Discard (accessibility labels include the name). "Retry all" above the list.
- Retry and Retry all call the use case, then `syncNow`.
- Discard confirms with the same pattern as the task detail delete; Cancel changes nothing. After confirming, `syncNow`.
- A rejected use case shows an inline error (`errorSentence`).
- The list reloads when `blockedCount` or `rejectedCount` change (parking does not fire `dataChanges`).

Copy (key: en / es):

| key | en | es |
|---|---|---|
| attentionTitle | Unsynced changes | Cambios sin sincronizar |
| attentionEmpty | Everything is synced | Todo está sincronizado |
| attentionRetry | Retry | Reintentar |
| attentionRetryAll | Retry all | Reintentar todo |
| attentionDiscard | Discard | Descartar |
| attentionBlocked | Blocked | Bloqueado |
| attentionRejected | Rejected | Rechazado |
| attentionBlockedWhy | The server can't take it yet. Retry after fixing the cause. | El servidor aún no puede aceptarlo. Reintenta cuando se resuelva la causa. |
| attentionRejectedWhy | The server refused it. Edit the item or discard the change. | El servidor lo rechazó. Edita el elemento o descarta el cambio. |
| attentionServerSaid | Server: {message} | Servidor: {message} |
| attentionUnnamed | Untitled | Sin nombre |
| attentionDiscardTitle | Discard changes? | ¿Descartar cambios? |
| attentionDiscardKnown | All unsynced changes to "{name}" will be lost. The server's version returns at the next sync. | Se perderán todos los cambios sin subir de "{name}". La versión del servidor volverá en la próxima sincronización. |
| attentionDiscardNew | "{name}" was never synced and will be deleted from this phone, along with what depends only on it. Tasks in a new list stay without a list. | "{name}" nunca se sincronizó y se borrará de este teléfono, junto con lo que dependa solo de él. Las tareas de una lista nueva quedan sin lista. |
| attentionKind{List,Task,Subtask,Tag,TaskTag,Class,Event} | List, Task, Subtask, Tag, Task tag, Class, Event | Lista, Tarea, Subtarea, Etiqueta, Etiqueta de tarea, Clase, Evento |
| attentionOp{Upsert,Delete,Start,Pause,Complete} | Save, Delete, Start, Pause, Complete | Guardar, Borrar, Iniciar, Pausar, Completar |

- [ ] **Step 1: Failing tests** with `renderSignedIn({ sync })`, a fake source whose snapshot has `rejectedCount: 1` and a `syncNow` jest mock, and a parked task in the world:

```ts
it('opens from the status line and shows what failed and why', ...) // press 'change needs attention' → title, task name, 'Rejected', 'Server: bad'
it('is not pressable when nothing is parked', ...)
it('retries one element and asks for a sync', ...) // entry pending, syncNow called, empty state
it('discards only after confirming', ...)         // cancel keeps entry; confirm removes it
it('uses the never-synced wording for a new element', ...)
it('shows a list that was parked while open', ...) // park another, push a new snapshot → second row
it('shows an error when discarding fails', ...)    // make attention.discard reject
it('is worded in Spanish', ...)                    // locale: 'es' → 'Cambios sin sincronizar'
```

- [ ] **Step 2:** `npx jest syncAttention` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → PASS (catalog parity test included).
- [ ] **Step 5:** Commit `feat(native-client): add the unsynced changes screen`, push.

### Task 6: Emulator check and docs

**Files:** Modify `README.md` (Sync section: 400 handling, full pull, attention screen), `src/presentation/screens/README.md`, `odd/tasks/mobile-app.md` (tick M5e, evidence, next step M6).

- [ ] **Step 1:** Run on an emulator against the local backend (README "Setup" and "Configuration") with a throwaway user: provoke a blocked change through a plan limit, retry it, discard it; discard a change to a synced task and confirm the server value returns; repeat one discard offline. Check dark theme and font scale 1.5.
- [ ] **Step 2:** Record exactly what was run and seen; if no emulator is available, write that it was not verified.
- [ ] **Step 3:** Clean up the throwaway user and processes; commit `docs(native-client): record M5e verification`, push.
