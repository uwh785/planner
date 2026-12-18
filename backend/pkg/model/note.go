package model

import (
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"
)

const (
	noteTitleMaxLength    = 200
	noteBodyMaxLength     = 20000
	noteIDMaxLength       = 64
	noteParentIDMaxLength = noteIDMaxLength
)

// Note is a page of free text. Pages form a tree through ParentID; a nil
// ParentID is a root. The body is Markdown kept as typed.
type Note struct {
	UserID    string  `json:"user_id"`
	NoteID    string  `json:"note_id"`
	ParentID  *string `json:"parent_id"`
	Title     string  `json:"title"`
	Body      string  `json:"body"`
	CreatedAt int64   `json:"created_at"`
	UpdatedAt int64   `json:"updated_at"`
}

// NoteSummary is a page as the page tree lists it: no body. It is a separate
// type, not a Note with an empty body, so a client cannot mistake "not loaded"
// for "empty" and save the empty text back.
type NoteSummary struct {
	UserID    string  `json:"user_id"`
	NoteID    string  `json:"note_id"`
	ParentID  *string `json:"parent_id"`
	Title     string  `json:"title"`
	CreatedAt int64   `json:"created_at"`
	UpdatedAt int64   `json:"updated_at"`
}

// ValidateNote trims the title and validates n in place. An empty title is
// allowed (clients show it as untitled). The parent is not required to exist:
// offline pushes can deliver a child before its parent, or after another
// device deleted the parent, and clients show such pages at the root.
func ValidateNote(n *Note) error {
	// Postgres cannot store a NUL in TEXT; refuse it here so the client gets a
	// 400 instead of a 500 it would retry forever.
	if strings.ContainsRune(n.NoteID+n.Title+n.Body, 0) {
		return errors.New("text must not contain a NUL character")
	}
	if utf8.RuneCountInString(n.NoteID) > noteIDMaxLength {
		return fmt.Errorf("note_id must be %d characters or fewer", noteIDMaxLength)
	}
	n.Title = strings.TrimSpace(n.Title)
	if utf8.RuneCountInString(n.Title) > noteTitleMaxLength {
		return fmt.Errorf("title must be %d characters or fewer", noteTitleMaxLength)
	}
	if utf8.RuneCountInString(n.Body) > noteBodyMaxLength {
		return fmt.Errorf("body must be %d characters or fewer", noteBodyMaxLength)
	}
	if n.ParentID != nil {
		switch {
		case strings.ContainsRune(*n.ParentID, 0):
			return errors.New("text must not contain a NUL character")
		case *n.ParentID == "":
			n.ParentID = nil
		case utf8.RuneCountInString(*n.ParentID) > noteParentIDMaxLength:
			return fmt.Errorf("parent_id must be %d characters or fewer", noteParentIDMaxLength)
		case *n.ParentID == n.NoteID:
			return fmt.Errorf("a note cannot be its own parent")
		}
	}
	return nil
}
