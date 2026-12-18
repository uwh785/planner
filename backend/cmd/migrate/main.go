package main

import (
	"context"
	"log"
	"os"

	"github.com/joho/godotenv"

	"planner/pkg/db"
)

func main() {
	godotenv.Load()

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		log.Fatal("DATABASE_URL is required")
	}

	pool, err := db.NewPool(context.Background(), dbURL)
	if err != nil {
		log.Fatalf("unable to connect: %v", err)
	}
	defer pool.Close()

	migrations := []string{
		`CREATE TABLE IF NOT EXISTS app_users (
			user_id       TEXT PRIMARY KEY,
			email         TEXT UNIQUE NOT NULL,
			name          TEXT NOT NULL,
			password_hash TEXT NOT NULL,
			role          TEXT DEFAULT 'user',
			status        TEXT DEFAULT 'active',
			created_at    BIGINT DEFAULT EXTRACT(EPOCH FROM NOW()) * 1000
		)`,
		`CREATE TABLE IF NOT EXISTS task_lists (
			user_id    TEXT NOT NULL REFERENCES app_users(user_id),
			list_id    TEXT PRIMARY KEY,
			name       TEXT NOT NULL,
			color      TEXT DEFAULT '#0A84FF',
			icon       TEXT DEFAULT 'list',
			sort_order INT DEFAULT 0,
			updated_at BIGINT DEFAULT 0,
			deleted    INT DEFAULT 0
		)`,
		`CREATE INDEX IF NOT EXISTS idx_task_lists_user ON task_lists(user_id)`,
		`CREATE TABLE IF NOT EXISTS tasks (
			user_id     TEXT NOT NULL REFERENCES app_users(user_id),
			list_id     TEXT,
			task_id     TEXT PRIMARY KEY,
			title       TEXT NOT NULL,
			description TEXT DEFAULT '',
			priority    INT DEFAULT 0,
			status      TEXT DEFAULT 'pending',
			due_date    BIGINT,
			duration_ms BIGINT,
			started_at  BIGINT,
			completed_at BIGINT,
			sort_order  INT DEFAULT 0,
			updated_at  BIGINT DEFAULT 0,
			deleted     INT DEFAULT 0
		)`,
		`CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks(user_id, status)`,
		`CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, due_date)`,
		`CREATE TABLE IF NOT EXISTS subtasks (
			user_id    TEXT NOT NULL REFERENCES app_users(user_id),
			task_id    TEXT NOT NULL REFERENCES tasks(task_id),
			subtask_id TEXT PRIMARY KEY,
			title      TEXT NOT NULL,
			completed  BOOLEAN DEFAULT FALSE,
			sort_order INT DEFAULT 0,
			updated_at BIGINT DEFAULT 0,
			deleted    INT DEFAULT 0
		)`,
		`CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(user_id, task_id)`,
		`CREATE TABLE IF NOT EXISTS tags (
			user_id TEXT NOT NULL REFERENCES app_users(user_id),
			tag_id  TEXT PRIMARY KEY,
			name    TEXT NOT NULL,
			color   TEXT DEFAULT '#8E8E93'
		)`,
		`CREATE INDEX IF NOT EXISTS idx_tags_user ON tags(user_id)`,
		`CREATE TABLE IF NOT EXISTS task_tags (
			user_id TEXT NOT NULL,
			task_id TEXT NOT NULL REFERENCES tasks(task_id),
			tag_id  TEXT NOT NULL REFERENCES tags(tag_id),
			PRIMARY KEY (user_id, task_id, tag_id)
		)`,
		`CREATE TABLE IF NOT EXISTS class_sessions (
			user_id      TEXT NOT NULL REFERENCES app_users(user_id),
			class_id     TEXT PRIMARY KEY,
			subject      TEXT NOT NULL,
			day_of_week  INT NOT NULL,
			start_minute INT NOT NULL,
			end_minute   INT NOT NULL,
			room         TEXT DEFAULT '',
			teacher      TEXT DEFAULT '',
			color        TEXT DEFAULT '#0A84FF',
			updated_at   BIGINT DEFAULT 0,
			deleted      INT DEFAULT 0,
			CHECK (day_of_week >= 0 AND day_of_week <= 6),
			CHECK (start_minute >= 0 AND start_minute < end_minute AND end_minute <= 1440)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_class_sessions_user_day ON class_sessions(user_id, day_of_week)`,
		`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_all_day BOOLEAN NOT NULL DEFAULT false`,
		`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS elapsed_ms BIGINT NOT NULL DEFAULT 0`,
		`CREATE TABLE IF NOT EXISTS subscription (
			user_id    TEXT PRIMARY KEY REFERENCES app_users(user_id) ON DELETE CASCADE,
			plan       TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
			status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired')),
			started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
			expires_at TIMESTAMPTZ,
			updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
		)`,
		// Subjects are written upper-cased by model.ValidateClassSession, so
		// rows written before that rule are normalized here. Both statements are
		// written to be no-ops once the data already matches, because this file
		// replays every statement on every run.
		`UPDATE class_sessions
		    SET subject = upper(btrim(subject))
		  WHERE deleted = 0
		    AND subject IS DISTINCT FROM upper(btrim(subject))`,
		// Collapses accent variants of the same course ("FISICA" / "FÍSICA")
		// into one spelling per user, preferring the accented one so the
		// timetable keeps reading correctly. Scoped to user_id: two people may
		// of course have subjects with the same name.
		//
		// normalize(..., NFKD) decomposes "Í" into "I" plus a combining acute;
		// it does not remove it, so the marks are stripped explicitly. Postgres
		// regexes take the \u0300 escape directly -- the U&'...' string
		// syntax does not work inside a character class.
		//
		// This cannot invent a missing accent on a subject that only exists in
		// one spelling ("MATEMATICA" stays as-is): only a variant the user
		// actually wrote can win.
		`WITH variants AS (
		    SELECT user_id,
		           subject,
		           upper(regexp_replace(normalize(subject, NFKD), '[\u0300-\u036f]', '', 'g')) AS fold_key,
		           (regexp_replace(normalize(subject, NFKD), '[\u0300-\u036f]', '', 'g') <> subject) AS has_diacritics,
		           count(*) AS uses
		      FROM class_sessions
		     WHERE deleted = 0
		     GROUP BY user_id, subject
		 ),
		 canonical AS (
		    SELECT DISTINCT ON (user_id, fold_key)
		           user_id, fold_key, subject AS winner
		      FROM variants
		     ORDER BY user_id, fold_key, has_diacritics DESC, uses DESC, subject
		 )
		 UPDATE class_sessions c
		    SET subject = k.winner
		   FROM canonical k
		  WHERE c.user_id = k.user_id
		    AND c.deleted = 0
		    AND upper(regexp_replace(normalize(c.subject, NFKD), '[\u0300-\u036f]', '', 'g')) = k.fold_key
		    AND c.subject IS DISTINCT FROM k.winner`,
		`CREATE TABLE IF NOT EXISTS events (
			user_id     TEXT NOT NULL REFERENCES app_users(user_id),
			event_id    TEXT PRIMARY KEY,
			title       TEXT NOT NULL,
			description TEXT DEFAULT '',
			location    TEXT DEFAULT '',
			start_at    BIGINT NOT NULL,
			end_at      BIGINT,
			all_day     BOOLEAN NOT NULL DEFAULT false,
			color       TEXT DEFAULT '#0A84FF',
			updated_at  BIGINT DEFAULT 0,
			deleted     INT DEFAULT 0,
			CHECK (end_at IS NULL OR end_at >= start_at)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_events_user_start ON events(user_id, start_at)`,
		`ALTER TABLE events ADD COLUMN IF NOT EXISTS remind BOOLEAN NOT NULL DEFAULT false`,
		// Offline sync: tags and task_tags gain the change-tracking columns the
		// other synced tables already have, so deletes can be reported as tombstones.
		`ALTER TABLE tags ADD COLUMN IF NOT EXISTS updated_at BIGINT DEFAULT 0`,
		`ALTER TABLE tags ADD COLUMN IF NOT EXISTS deleted INT DEFAULT 0`,
		`ALTER TABLE task_tags ADD COLUMN IF NOT EXISTS updated_at BIGINT DEFAULT 0`,
		`ALTER TABLE task_tags ADD COLUMN IF NOT EXISTS deleted INT DEFAULT 0`,
		// Backfill so existing rows sort after any cursor a client could hold.
		`UPDATE tags SET updated_at = (extract(epoch FROM now()) * 1000)::bigint WHERE updated_at = 0`,
		`UPDATE task_tags SET updated_at = (extract(epoch FROM now()) * 1000)::bigint WHERE updated_at = 0`,
		// Delta pull filters by (user_id, updated_at).
		`CREATE INDEX IF NOT EXISTS idx_task_lists_user_updated ON task_lists(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_tasks_user_updated ON tasks(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_subtasks_user_updated ON subtasks(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_tags_user_updated ON tags(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_task_tags_user_updated ON task_tags(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_class_sessions_user_updated ON class_sessions(user_id, updated_at)`,
		`CREATE INDEX IF NOT EXISTS idx_events_user_updated ON events(user_id, updated_at)`,
		// Opaque rotating refresh tokens. Only the SHA-256 hex of a token is
		// stored; a family groups every token descended from one login so reuse of
		// a rotated token can revoke them all.
		`CREATE TABLE IF NOT EXISTS refresh_tokens (
			token_hash TEXT PRIMARY KEY,
			user_id    TEXT NOT NULL REFERENCES app_users(user_id),
			family_id  TEXT NOT NULL,
			created_at BIGINT NOT NULL,
			expires_at BIGINT NOT NULL,
			revoked_at BIGINT
		)`,
		`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens(family_id)`,
		// Idempotency keys for sync push timer ops: a replayed change_id must not
		// apply twice. Purged per user by applied_at.
		`CREATE TABLE IF NOT EXISTS sync_changes (
			user_id    TEXT NOT NULL REFERENCES app_users(user_id),
			change_id  TEXT NOT NULL,
			applied_at BIGINT NOT NULL,
			PRIMARY KEY (user_id, change_id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_sync_changes_applied ON sync_changes(applied_at)`,
		// Rotation time of a refresh token (NULL = never rotated). Together with
		// revoked_at it tells a rotated token (retry grace window) from one killed
		// by logout or reuse detection.
		`ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS rotated_at BIGINT`,
		// Notes: pages of text in a tree. parent_id has no foreign key on purpose:
		// offline pushes may deliver a child before its parent, or after another
		// device deleted the parent.
		`CREATE TABLE IF NOT EXISTS notes (
			user_id    TEXT NOT NULL REFERENCES app_users(user_id),
			note_id    TEXT PRIMARY KEY,
			parent_id  TEXT,
			title      TEXT NOT NULL DEFAULT '',
			body       TEXT NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL,
			deleted    INT NOT NULL DEFAULT 0
		)`,
		`CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON notes(user_id, updated_at)`,
	}

	for i, m := range migrations {
		if _, err := pool.Exec(context.Background(), m); err != nil {
			log.Fatalf("migration %d failed: %v", i+1, err)
		}
		log.Printf("migration %d: OK", i+1)
	}

	log.Println("all migrations completed")
}
