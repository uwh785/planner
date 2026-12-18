package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"planner/pkg/store"
)

// TestNotesAPIIntegration drives the notes handlers like a client: CRUD with a
// subpage, an idempotent replay, the Free-plan cap of 20 pages and the plan
// view. Skipped unless TEST_DATABASE_URL is set; cleans up after itself.
func TestNotesAPIIntegration(t *testing.T) {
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
	user, err := s.Register(fmt.Sprintf("notes-api-%d@example.com", time.Now().UnixNano()), "Notes", "hash")
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	t.Cleanup(func() {
		for _, table := range []string{"notes", "subscription"} {
			if _, err := pool.Exec(context.Background(), `DELETE FROM `+table+` WHERE user_id = $1`, user.UserID); err != nil {
				t.Errorf("cleanup: delete %s: %v", table, err)
			}
		}
		if _, err := pool.Exec(context.Background(), `DELETE FROM app_users WHERE user_id = $1`, user.UserID); err != nil {
			t.Errorf("cleanup: delete app_users: %v", err)
		}
	})

	call := func(h http.HandlerFunc, method, id, body string) (int, map[string]any) {
		t.Helper()
		req := httptest.NewRequest(method, "/", strings.NewReader(body))
		rc := chi.NewRouteContext()
		rc.URLParams.Add("id", id)
		req = req.WithContext(context.WithValue(req.Context(), chi.RouteCtxKey, rc))
		rec := httptest.NewRecorder()
		h(rec, withClaims(req, user.UserID))
		var out map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatalf("decode %q: %v", rec.Body.String(), err)
		}
		return rec.Code, out
	}
	data := func(out map[string]any) map[string]any { return out["data"].(map[string]any) }

	code, out := call(a.createNote, http.MethodPost, "", `{"note_id":"n_root","title":"Root","body":"hello"}`)
	if code != http.StatusCreated {
		t.Fatalf("create root: status %d, want 201", code)
	}
	if code, _ = call(a.createNote, http.MethodPost, "", `{"note_id":"n_kid","parent_id":"n_root","title":"Kid"}`); code != http.StatusCreated {
		t.Fatalf("create child: status %d, want 201", code)
	}
	code, out = call(a.createNote, http.MethodPost, "", `{"note_id":"n_root","title":"Changed"}`)
	if code != http.StatusOK || data(out)["title"] != "Root" {
		t.Errorf("replay: status %d, data %v, want 200 and the stored title", code, out)
	}

	code, out = call(a.getNote, http.MethodGet, "n_root", "")
	if code != http.StatusOK || data(out)["body"] != "hello" {
		t.Errorf("get: status %d, data %v, want the body", code, out)
	}
	code, out = call(a.updateNote, http.MethodPut, "n_kid", `{"title":"Kid 2","body":"b","parent_id":"n_root"}`)
	if code != http.StatusOK || data(out)["title"] != "Kid 2" {
		t.Errorf("update: status %d, data %v", code, out)
	}
	if code, _ = call(a.updateNote, http.MethodPut, "missing", `{"title":"x"}`); code != http.StatusNotFound {
		t.Errorf("update missing: status %d, want 404", code)
	}

	code, out = call(a.listNotes, http.MethodGet, "", "")
	items := out["data"].([]any)
	if _, hasBody := items[0].(map[string]any)["body"]; code != http.StatusOK || len(items) != 2 || hasBody {
		t.Errorf("list: status %d, %v, want 2 notes with no body field", code, out)
	}

	if code, _ = call(a.deleteNote, http.MethodDelete, "n_root", ""); code != http.StatusOK {
		t.Fatalf("delete: status %d, want 200", code)
	}
	if code, out = call(a.listNotes, http.MethodGet, "", ""); len(out["data"].([]any)) != 0 {
		t.Errorf("after deleting the root the child must go too, got %v", out)
	}
	if code, _ = call(a.deleteNote, http.MethodDelete, "n_root", ""); code != http.StatusNotFound {
		t.Errorf("delete twice: status %d, want 404", code)
	}

	// Free cap: 20 active pages. The root and child above are deleted.
	for i := 0; i < 20; i++ {
		body := fmt.Sprintf(`{"note_id":"n_cap_%d","title":"N%d"}`, i, i)
		if code, _ = call(a.createNote, http.MethodPost, "", body); code != http.StatusCreated {
			t.Fatalf("note %d: status %d, want 201", i, code)
		}
	}
	if code, _ = call(a.createNote, http.MethodPost, "", `{"note_id":"n_cap_20","title":"one too many"}`); code != http.StatusPaymentRequired {
		t.Errorf("note 21: status %d, want 402", code)
	}
	if code, _ = call(a.createNote, http.MethodPost, "", `{"note_id":"n_cap_0","title":"replay"}`); code != http.StatusOK {
		t.Errorf("replay at the cap: status %d, want 200", code)
	}

	view, err := a.planView(user.UserID)
	if err != nil {
		t.Fatalf("planView: %v", err)
	}
	if view.Limits.MaxNotes != 20 || view.Usage.Notes != 20 || view.Upgrades["notes"] != 0 {
		t.Errorf("planView = %+v, want max 20, used 20, none remaining", view)
	}
}
