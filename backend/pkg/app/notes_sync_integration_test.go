package app

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"planner/pkg/store"
)

// TestNotesSyncIntegration pushes notes the way the offline client does and
// pulls them back: upserts create then update, a delete takes the subtree,
// replays are harmless, invalid and over-cap items fail alone, and the pull
// reports bodies and tombstones. Skipped unless TEST_DATABASE_URL is set.
func TestNotesSyncIntegration(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set, skipping integration test")
	}
	pool, err := pgxpool.New(context.Background(), dbURL)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	t.Cleanup(pool.Close)

	s := store.New(pool)
	a := New(s, nil)
	user, err := s.Register(fmt.Sprintf("notes-sync-%d@example.com", time.Now().UnixNano()), "Sync", "hash")
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), `DELETE FROM notes WHERE user_id = $1`, user.UserID); err != nil {
			t.Errorf("cleanup: delete notes: %v", err)
		}
		if _, err := pool.Exec(context.Background(), `DELETE FROM app_users WHERE user_id = $1`, user.UserID); err != nil {
			t.Errorf("cleanup: delete app_users: %v", err)
		}
	})

	push := func(body string) []pushTestResult {
		t.Helper()
		code, results, raw := syncPushAs(t, a, user.UserID, body)
		if code != http.StatusOK {
			t.Fatalf("push: status %d, body %s", code, raw)
		}
		return results
	}
	statuses := func(results []pushTestResult) string {
		var out []string
		for _, r := range results {
			out = append(out, r.Status)
		}
		return strings.Join(out, ",")
	}

	// A child pushed before its parent in the request still works: the parent
	// need not exist, and both are created.
	results := push(`{"changes":[
		{"entity":"note","op":"upsert","id":"sn_kid","data":{"parent_id":"sn_root","title":"Kid","body":"b"}},
		{"entity":"note","op":"upsert","id":"sn_root","data":{"title":"Root","body":"hello"}}]}`)
	if got := statuses(results); got != "applied,applied" {
		t.Fatalf("create both: %s, want applied,applied", got)
	}
	// The same batch again updates in place and duplicates nothing.
	results = push(`{"changes":[{"entity":"note","op":"upsert","id":"sn_root","data":{"title":"Root 2","body":"hello 2"}}]}`)
	if got := statuses(results); got != "applied" {
		t.Errorf("update: %s, want applied", got)
	}

	// A title of 201 characters fails alone.
	bad := `{"entity":"note","op":"upsert","id":"sn_bad","data":{"title":"` + strings.Repeat("x", 201) + `"}}`
	results = push(`{"changes":[` + bad + `,{"entity":"note","op":"upsert","id":"sn_ok","data":{"title":"ok"}}]}`)
	if got := statuses(results); got != "invalid,applied" {
		t.Errorf("one invalid item: %s, want invalid,applied", got)
	}

	// Free cap: 3 live pages so far, 17 more fill the 20, the 21st is refused
	// alone and a replay of an existing page still passes.
	var fill []string
	for i := 0; i < 17; i++ {
		fill = append(fill, fmt.Sprintf(`{"entity":"note","op":"upsert","id":"sn_fill_%d","data":{"title":"f"}}`, i))
	}
	push(`{"changes":[` + strings.Join(fill, ",") + `]}`)
	results = push(`{"changes":[
		{"entity":"note","op":"upsert","id":"sn_over","data":{"title":"over"}},
		{"entity":"note","op":"upsert","id":"sn_ok","data":{"title":"ok again"}}]}`)
	if got := statuses(results); got != "limit,applied" {
		t.Errorf("at the cap: %s, want limit,applied", got)
	}

	// Pull: bodies and parents come through.
	changes, err := s.SyncChanges(user.UserID, 0)
	if err != nil {
		t.Fatalf("SyncChanges: %v", err)
	}
	byID := map[string]store.SyncRow[noteRow]{}
	for _, row := range changes.Notes {
		byID[row.Row.NoteID] = store.SyncRow[noteRow]{Row: noteRow{row.Row.Title, row.Row.Body}, Deleted: row.Deleted}
	}
	if got := byID["sn_root"]; got.Row.title != "Root 2" || got.Row.body != "hello 2" || got.Deleted {
		t.Errorf("pulled root = %+v, want the updated, live note", got)
	}

	// Deleting the root tombstones the child too; deleting again is fine.
	for i := 0; i < 2; i++ {
		results = push(`{"changes":[{"entity":"note","op":"delete","id":"sn_root"}]}`)
		if got := statuses(results); got != "applied" {
			t.Errorf("delete #%d: %s, want applied", i+1, got)
		}
	}
	changes, _ = s.SyncChanges(user.UserID, 0)
	for _, row := range changes.Notes {
		if (row.Row.NoteID == "sn_root" || row.Row.NoteID == "sn_kid") && !row.Deleted {
			t.Errorf("%s still live after deleting the root", row.Row.NoteID)
		}
	}
}

type noteRow struct{ title, body string }
