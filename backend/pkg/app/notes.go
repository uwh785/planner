package app

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"planner/pkg/auth"
	"planner/pkg/model"
	"planner/pkg/plan"
	"planner/pkg/store"
)

// --- notes ---

// listNotes answers with the page tree: titles and parents, no bodies.
func (a *App) listNotes(w http.ResponseWriter, r *http.Request) {
	claims := auth.GetUser(r)
	items, err := a.store.ListNotes(claims.UserID)
	if err != nil {
		errResp(w, http.StatusInternalServerError, "failed to list notes")
		return
	}
	if items == nil {
		items = []model.NoteSummary{}
	}
	dataResp(w, http.StatusOK, items)
}

func (a *App) getNote(w http.ResponseWriter, r *http.Request) {
	claims := auth.GetUser(r)
	n, err := a.store.GetNote(claims.UserID, chi.URLParam(r, "id"))
	if err != nil {
		errResp(w, http.StatusNotFound, "note not found")
		return
	}
	dataResp(w, http.StatusOK, n)
}

func (a *App) createNote(w http.ResponseWriter, r *http.Request) {
	claims := auth.GetUser(r)
	var n model.Note
	if !decodeJSONOrRespond(w, r, &n) {
		return
	}
	if err := model.ValidateNote(&n); err != nil {
		errResp(w, http.StatusBadRequest, err.Error())
		return
	}
	createIdempotent(w, n.NoteID,
		func() (model.Note, error) { return a.store.ReplayNote(claims.UserID, n.NoteID) },
		func() bool { return a.enforceLimit(w, r, plan.ResourceNote) },
		func() (model.Note, error) { return a.store.CreateNote(claims.UserID, n) },
		"failed to create note")
}

func (a *App) updateNote(w http.ResponseWriter, r *http.Request) {
	var n model.Note
	if !decodeJSONOrRespond(w, r, &n) {
		return
	}
	n.NoteID = chi.URLParam(r, "id")
	if err := model.ValidateNote(&n); err != nil {
		errResp(w, http.StatusBadRequest, err.Error())
		return
	}
	claims := auth.GetUser(r)
	if err := a.store.UpdateNote(claims.UserID, n); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			errResp(w, http.StatusNotFound, "note not found")
			return
		}
		errResp(w, http.StatusInternalServerError, "failed to update note")
		return
	}
	updated, err := a.store.GetNote(claims.UserID, n.NoteID)
	if err != nil {
		errResp(w, http.StatusInternalServerError, "failed to load updated note")
		return
	}
	dataResp(w, http.StatusOK, updated)
}

// deleteNote removes the page and every page below it.
func (a *App) deleteNote(w http.ResponseWriter, r *http.Request) {
	claims := auth.GetUser(r)
	if err := a.store.DeleteNote(claims.UserID, chi.URLParam(r, "id")); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			errResp(w, http.StatusNotFound, "note not found")
			return
		}
		errResp(w, http.StatusInternalServerError, "failed to delete note")
		return
	}
	dataResp(w, http.StatusOK, map[string]string{"message": "deleted"})
}
