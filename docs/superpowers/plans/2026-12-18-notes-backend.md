# Notas: backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entidad `note` en el backend Go: modelo, almacenamiento, API REST, sincronización (pull y push) y límite del plan Free.

**Architecture:** Se sigue el patrón de `events` (modelo con validación, store con `Replay*` e idempotencia, handlers con `createIdempotent`, entrada en `entityKeys`, pull y push). El borrado propaga el tombstone a las subpáginas con una consulta recursiva.

**Tech Stack:** Go, chi, pgx, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-18-notes-design.md` (solo la parte de backend; web y móvil tendrán sus propios planes).

## Global Constraints

- Migraciones: solo se añaden al final de la lista de `backend/cmd/migrate/main.go`, idempotentes (`IF NOT EXISTS`); no se editan las anteriores.
- Título hasta 200 caracteres (puede estar vacío), cuerpo hasta 20 000; se cuentan caracteres (`utf8.RuneCountInString`), no bytes.
- Límite Free: 20 páginas activas (`MaxNotes`), Pro ilimitado; el techo de almacenamiento de todos los planes es 2000 páginas (cuenta también las borradas).
- Superar el límite del plan responde 402; superar el techo, 409 (como los demás recursos).
- `parent_id` igual al propio `note_id` se rechaza; un padre inexistente o borrado se acepta.
- Código y comentarios en inglés. Commits convencionales, en `main`, con push; sin ramas.
- Las pruebas de integración necesitan `TEST_DATABASE_URL`; sin ella se saltan.

## Review Focus

- Borrar una página con subpáginas anidadas a varios niveles: todas quedan con tombstone y el cursor de `GET /api/sync` las ve.
- Un ciclo en `parent_id` (A→B→A) hecho por dos dispositivos: borrar A no se cuelga ni falla.
- Reenviar el mismo borrado o la misma creación (cliente sin conexión): idempotente, sin error y sin consumir el límite.
- Crear la página 21 en Free: 402; en la 2001 de cualquier plan: 409; reenviar una página ya creada con el límite lleno: 200.
- Cuerpo de 20 000 caracteres con tildes (más de 20 000 bytes): se acepta; 20 001 caracteres: se rechaza.

---

### Task 1: Plan: recurso `note`, límite y techo

**Files:**
- Modify: `backend/pkg/plan/plan.go`
- Test: `backend/pkg/plan/plan_test.go`

**Interfaces:**
- Produces: `plan.ResourceNote Resource = "notes"`; campo `Limits.MaxNotes int`; `limitsByPlan[Free].MaxNotes == 20`, Pro `Unlimited`; `CeilingFor(ResourceNote) == 2000`; `Limits.Check(p, ResourceNote, current)` aplica `MaxNotes`.

- [ ] **Step 1: Write the failing tests** in `plan_test.go`: `TestNoteLimits` (Free: `Check(Free, ResourceNote, 19)` nil, `Check(Free, ResourceNote, 20)` es `*LimitError` con `Limit == 20`; Pro con 10 000 nil) y `TestNoteCeiling` (`CheckCeiling(ResourceNote, 1999)` nil, `2000` es `*CeilingError`).
- [ ] **Step 2: Run** `cd backend && go test ./pkg/plan/ -run 'Note' -v`. Expected: error de compilación (`ResourceNote` indefinido).
- [ ] **Step 3: Implement** en `plan.go`: constante `ResourceNote`, campo `MaxNotes` en `Limits`, valores en `limitsByPlan`, `case ResourceNote` en `Limits.cap`, entrada `ResourceNote: 2000` en `storageCeilings`.
- [ ] **Step 4: Run** `go test ./pkg/plan/ -v`. Expected: PASS (todos).
- [ ] **Step 5: Commit** `feat(backend): add the note plan limit and storage ceiling`.

### Task 2: Modelo `Note` y validación

**Files:**
- Create: `backend/pkg/model/note.go`
- Test: `backend/pkg/model/note_test.go`

**Interfaces:**
- Produces: `model.Note{UserID, NoteID, ParentID *string, Title, Body string, CreatedAt, UpdatedAt int64}` con etiquetas JSON `user_id`, `note_id`, `parent_id`, `title`, `body`, `created_at`, `updated_at`; `func ValidateNote(n *Note) error`.

- [ ] **Step 1: Write the failing tests** `TestValidateNote` en tabla: título con espacios se recorta (`"  Hola "` → `"Hola"`); título vacío válido; título de 200 caracteres válido y de 201 inválido; título de 200 caracteres de 2 bytes (`"ñ"`) válido; cuerpo de 20 000 caracteres de 2 bytes válido y de 20 001 inválido; el cuerpo no se recorta (`"\n texto \n"` se conserva); `ParentID` igual a `NoteID` inválido; `ParentID` vacío (`""`) se normaliza a `nil`; `ParentID` de más de 64 caracteres inválido.
- [ ] **Step 2: Run** `go test ./pkg/model/ -run TestValidateNote -v`. Expected: FAIL (no compila).
- [ ] **Step 3: Implement** `Note` y `ValidateNote` en `note.go`, con constantes `noteTitleMaxLength = 200`, `noteBodyMaxLength = 20000`, `noteParentIDMaxLength = 64`, mismo estilo de errores que `ValidateEvent`.
- [ ] **Step 4: Run** `go test ./pkg/model/ -v`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(backend): add the note model and validation`.

### Task 3: Migración y almacenamiento

**Files:**
- Modify: `backend/cmd/migrate/main.go` (al final de la lista de sentencias)
- Create: `backend/pkg/store/notes.go`
- Modify: `backend/pkg/store/sync.go` (`entityKeys`, constante `EntityNote`)
- Test: `backend/pkg/store/note_integration_test.go`

**Interfaces:**
- Consumes: `model.Note`, `ValidateNote` (Task 2), `checkReplay`, `createResult`, `genID`, `ErrNotFound`, `ErrConflict` (existentes).
- Produces en `*Store`: `ListNotes(userID string) ([]model.Note, error)` (sin `Body`, orden `created_at, note_id`, solo vivas); `GetNote(userID, noteID string) (model.Note, error)`; `CreateNote(userID string, n model.Note) (model.Note, error)` (id `genID("note")` si falta; fija `CreatedAt` y `UpdatedAt`; `ON CONFLICT (note_id) DO NOTHING`); `ReplayNote(userID, noteID string) (model.Note, error)`; `UpdateNote(userID string, n model.Note) error` (reemplaza título, cuerpo y padre; `ErrNotFound` si no existe o está borrada); `DeleteNote(userID, noteID string) error` (tombstone de la página y de todas sus descendientes, `ErrNotFound` si la página no está viva); `CountNotesUsage(userID string) (NoteUsage, error)` con `NoteUsage{Active, Total int}`; `store.EntityNote Entity = "note"` en `entityKeys` como `{"notes", "note_id"}`.

- [ ] **Step 1: Write the failing integration test** `TestNotesIntegration` (patrón de `event_integration_test.go`, usa `newTestStore`, limpia `notes` del usuario): crear raíz y dos niveles de hijos; `ListNotes` los devuelve sin cuerpo y en orden de creación; `GetNote` trae el cuerpo; `GetNote` con otro usuario da error; `ReplayNote` da `ErrConflict` para el id de otro usuario y `ErrNotFound` para uno inexistente; `UpdateNote` cambia título, cuerpo y padre; `DeleteNote(raíz)` borra raíz e hijos (ya no se listan, `CountNotesUsage` da `Active == 0` y `Total == 3`); un ciclo creado a mano con `UPDATE` (A padre de B y B padre de A) se borra sin colgarse; `DeleteNote` repetido da `ErrNotFound`.
- [ ] **Step 2: Run** `cd backend && TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5434/planner go test ./pkg/store/ -run TestNotesIntegration -v`. Expected: FAIL (no compila).
- [ ] **Step 3: Add the migration**: `CREATE TABLE IF NOT EXISTS notes` con `user_id TEXT NOT NULL REFERENCES app_users(user_id)`, `note_id TEXT PRIMARY KEY`, `parent_id TEXT` (sin clave foránea, ver Global Constraints), `title TEXT NOT NULL DEFAULT ''`, `body TEXT NOT NULL DEFAULT ''`, `created_at BIGINT NOT NULL`, `updated_at BIGINT NOT NULL`, `deleted INT NOT NULL DEFAULT 0`; y `CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON notes(user_id, updated_at)`. Ejecutar `go run ./cmd/migrate` dos veces seguidas: ambas OK.
- [ ] **Step 4: Implement** `notes.go` con los métodos de Interfaces. `DeleteNote` usa un `WITH RECURSIVE` con `UNION` (no `UNION ALL`, para que un ciclo termine) sobre `parent_id`, restringido a `user_id` y `deleted = 0`, y un solo `UPDATE ... SET deleted = 1, updated_at = $now WHERE note_id IN (...)`; comprobar antes que la raíz está viva.
- [ ] **Step 5: Run** el test del Step 2 y `go test ./pkg/store/ -v`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(backend): store notes with cascading tombstones`.

### Task 4: API REST y límite en las creaciones

**Files:**
- Create: `backend/pkg/app/notes.go`
- Modify: `backend/pkg/app/app.go` (rutas dentro del grupo autenticado, junto a las de events; `enforceLimit` y `planView`)
- Modify: `backend/pkg/model/model.go` (`PlanLimits.MaxNotes` `json:"max_notes"`, `PlanUsage.Notes` `json:"notes"`)
- Test: `backend/pkg/app/notes_test.go` (sin base de datos: validación y rutas, como `event_test.go`) y `backend/pkg/app/notes_integration_test.go`

**Interfaces:**
- Consumes: Task 1 (`ResourceNote`, `MaxNotes`), Task 2, Task 3.
- Produces: `GET /api/notes`, `POST /api/notes`, `GET /api/notes/{id}`, `PUT /api/notes/{id}`, `DELETE /api/notes/{id}`; `(*App).guardNote(w http.ResponseWriter, r *http.Request) bool` (402 por plan, 409 por techo; usa `enforceLimit` con `ResourceNote`); `GET /api/subscription` incluye `limits.max_notes`, `usage.notes` y `remaining.notes`.

- [ ] **Step 1: Write the failing tests**. Sin base de datos: `POST /api/notes` con cuerpo de 20 001 caracteres da 400; con `parent_id` igual a `note_id` da 400; sin token da 401. Integración: crear, leer, actualizar y borrar con subpágina (el hijo desaparece de la lista); reenviar el `POST` con el mismo `note_id` da 200 y no duplica; con 20 páginas creadas, la 21 da 402 y reenviar la 20 da 200; `GET /api/subscription` trae `max_notes == 20`, `notes == 20` y `remaining.notes == 0`.
- [ ] **Step 2: Run** `go test ./pkg/app/ -run 'Note' -v` (con `TEST_DATABASE_URL`). Expected: FAIL.
- [ ] **Step 3: Implement** los handlers en `notes.go` siguiendo `listEvents`/`createEvent`/`updateEvent`/`deleteEvent`: `createIdempotent` con `ReplayNote`/`guardNote`/`CreateNote`; `PUT` fija `NoteID` desde la URL; `GET /api/notes` devuelve `[]` y nunca `null`. En `enforceLimit` añadir `case plan.ResourceNote` con `CountNotesUsage`; en `planView` contar con `CountNotesUsage(...).Active` y rellenar límites, uso y `Upgrades`.
- [ ] **Step 4: Run** `go test ./pkg/app/ -v` y `go vet ./...`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(backend): add the notes API and the Free plan note limit`.

### Task 5: Sincronización (pull y push)

**Files:**
- Modify: `backend/pkg/store/sync.go` (`SyncChanges.Notes`, consulta en `SyncChanges`)
- Modify: `backend/pkg/app/sync_push.go` (`pushRank`, `case store.EntityNote` en upsert y borrado)
- Test: `backend/pkg/store/sync_changes_integration_test.go`, `backend/pkg/app/sync_push_integration_test.go` (casos nuevos)

**Interfaces:**
- Consumes: Tasks 2 a 4.
- Produces: `GET /api/sync?since=` devuelve `"notes": [...]` con el cuerpo y los tombstones (`SyncRow[model.Note]`); `POST /api/sync/push` acepta `entity: "note"` con las operaciones `upsert` y `delete`; `pushRank[EntityNote] = 7`.

- [ ] **Step 1: Write the failing tests**: pull: una página creada, otra actualizada y otra borrada con hijos aparecen en `notes` con su `deleted`, y el cursor las ve; push: `upsert` crea y luego actualiza (segundo envío idéntico responde `exists`/aplicado sin duplicar, como las otras entidades), `upsert` con título de 201 caracteres es `invalid`, `upsert` de la página 21 en Free es `limit`, `delete` de una página con hijos deja a los hijos con tombstone, `delete` repetido es OK.
- [ ] **Step 2: Run** los tests nuevos. Expected: FAIL.
- [ ] **Step 3: Implement**: en `SyncChanges` una consulta con `syncRows` sobre `notes` (todas las columnas más `deleted`, orden `updated_at, note_id`, patrón de `events`); en `sync_push.go` el `case store.EntityNote` copiando el de `EntityEvent` (con `guardNote` adaptado a `*pushRecorder`, como `guardEvent`), el borrado con `DeleteNote` y la entrada en `pushRank`.
- [ ] **Step 4: Run** `go test ./... ` y `go vet ./...`. Expected: PASS; además `go run ./cmd/migrate` dos veces seguidas sin error.
- [ ] **Step 5: Commit** `feat(backend): sync notes through pull and push`.

### Task 6: Documentación

**Files:**
- Modify: `README.md` (tabla de endpoints y límites, si existe), `odd/tasks/offline-sync-backend.md` (nota breve de la entidad `note`)

- [ ] **Step 1: Document** los endpoints `/api/notes`, `max_notes` y la entidad `note` de la sincronización.
- [ ] **Step 2: Commit** `docs: document the notes endpoints`.
