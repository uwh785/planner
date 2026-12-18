package store

import (
	"context"
	"errors"
	"testing"

	"planner/pkg/model"
)

// TestNotesIntegration exercises the Note store methods against a real
// database. It is skipped unless TEST_DATABASE_URL is set.
func TestNotesIntegration(t *testing.T) {
	s, pool, user := newTestStore(t)
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), `DELETE FROM notes WHERE user_id = $1`, user.UserID); err != nil {
			t.Errorf("cleanup: delete notes: %v", err)
		}
	})

	root, err := s.CreateNote(user.UserID, model.Note{Title: "Root", Body: "text"})
	if err != nil {
		t.Fatalf("CreateNote: %v", err)
	}
	if root.NoteID == "" || root.CreatedAt == 0 {
		t.Fatalf("CreateNote: expected an id and a creation time, got %+v", root)
	}
	child, err := s.CreateNote(user.UserID, model.Note{Title: "Child", ParentID: &root.NoteID})
	if err != nil {
		t.Fatalf("CreateNote child: %v", err)
	}
	grandchild, err := s.CreateNote(user.UserID, model.Note{Title: "Grandchild", ParentID: &child.NoteID})
	if err != nil {
		t.Fatalf("CreateNote grandchild: %v", err)
	}

	list, err := s.ListNotes(user.UserID)
	if err != nil || len(list) != 3 {
		t.Fatalf("ListNotes: %d notes, err %v, want 3", len(list), err)
	}
	if list[0].NoteID != root.NoteID || list[0].Body != "" {
		t.Errorf("ListNotes: first = %+v, want the root without its body", list[0])
	}

	got, err := s.GetNote(user.UserID, root.NoteID)
	if err != nil || got.Body != "text" {
		t.Errorf("GetNote: %+v, err %v, want the body", got, err)
	}
	if _, err := s.GetNote("usr_someone_else", root.NoteID); err == nil {
		t.Error("GetNote: expected not found for a different user")
	}
	if _, err := s.ReplayNote("usr_someone_else", root.NoteID); !errors.Is(err, ErrConflict) {
		t.Errorf("ReplayNote (other user) = %v, want ErrConflict", err)
	}
	if _, err := s.ReplayNote(user.UserID, "note_missing"); !errors.Is(err, ErrNotFound) {
		t.Errorf("ReplayNote (missing) = %v, want ErrNotFound", err)
	}

	moved := model.Note{NoteID: grandchild.NoteID, Title: "Moved", Body: "new", ParentID: nil}
	if err := s.UpdateNote(user.UserID, moved); err != nil {
		t.Fatalf("UpdateNote: %v", err)
	}
	if got, _ := s.GetNote(user.UserID, grandchild.NoteID); got.Title != "Moved" || got.Body != "new" || got.ParentID != nil {
		t.Errorf("UpdateNote: %+v, want title, body and parent replaced", got)
	}
	if err := s.UpdateNote(user.UserID, model.Note{NoteID: "note_missing"}); !errors.Is(err, ErrNotFound) {
		t.Errorf("UpdateNote (missing) = %v, want ErrNotFound", err)
	}

	// Deleting the root takes the child with it, but not the moved page.
	if err := s.DeleteNote(user.UserID, root.NoteID); err != nil {
		t.Fatalf("DeleteNote: %v", err)
	}
	list, _ = s.ListNotes(user.UserID)
	if len(list) != 1 || list[0].NoteID != grandchild.NoteID {
		t.Errorf("after delete, list = %+v, want only the moved page", list)
	}
	if usage, _ := s.CountNotesUsage(user.UserID); usage.Active != 1 || usage.Total != 3 {
		t.Errorf("CountNotesUsage = %+v, want Active 1 and Total 3", usage)
	}
	if err := s.DeleteNote(user.UserID, root.NoteID); !errors.Is(err, ErrNotFound) {
		t.Errorf("DeleteNote twice = %v, want ErrNotFound", err)
	}

	// Two devices moving pages at once can leave a parent cycle: A under B and
	// B under A. Deleting one must still finish.
	a, _ := s.CreateNote(user.UserID, model.Note{Title: "A"})
	b, _ := s.CreateNote(user.UserID, model.Note{Title: "B", ParentID: &a.NoteID})
	if _, err := pool.Exec(context.Background(),
		`UPDATE notes SET parent_id = $2 WHERE note_id = $1`, a.NoteID, b.NoteID); err != nil {
		t.Fatalf("make a cycle: %v", err)
	}
	if err := s.DeleteNote(user.UserID, a.NoteID); err != nil {
		t.Fatalf("DeleteNote on a cycle: %v", err)
	}
	if got, _ := s.ListNotes(user.UserID); len(got) != 1 {
		t.Errorf("after deleting a cycle, %d notes remain, want 1", len(got))
	}
}
