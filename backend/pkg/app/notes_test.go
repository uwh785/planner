package app

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"

	"planner/pkg/auth"
)

// These tests cover the notes routes and the validation paths that answer
// before the store is touched, so they run without a database.

func TestNoteRoutesRegistered(t *testing.T) {
	a := &App{}
	router, ok := a.Handler().(chi.Routes)
	if !ok {
		t.Fatal("Handler() is not a chi.Routes")
	}
	want := map[string]bool{
		"GET /api/notes":         false,
		"POST /api/notes":        false,
		"GET /api/notes/{id}":    false,
		"PUT /api/notes/{id}":    false,
		"DELETE /api/notes/{id}": false,
	}
	err := chi.Walk(router, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		if _, ok := want[method+" "+route]; ok {
			want[method+" "+route] = true
		}
		return nil
	})
	if err != nil {
		t.Fatalf("chi.Walk: %v", err)
	}
	for route, found := range want {
		if !found {
			t.Errorf("route %s not registered", route)
		}
	}
}

func TestCreateNoteInvalidBodyReturns400(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{name: "not json", body: `nope`},
		{name: "body too long", body: `{"body":"` + strings.Repeat("a", 20001) + `"}`},
		{name: "its own parent", body: `{"note_id":"n1","parent_id":"n1"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &App{}
			req := httptest.NewRequest(http.MethodPost, "/", bytes.NewBufferString(tt.body))
			rec := httptest.NewRecorder()
			a.createNote(rec, withClaims(req, "u1"))
			if rec.Code != http.StatusBadRequest {
				t.Errorf("status = %d, want 400", rec.Code)
			}
		})
	}
}

func withClaims(r *http.Request, userID string) *http.Request {
	return r.WithContext(context.WithValue(r.Context(), auth.UserKey, &auth.Claims{UserID: userID}))
}
