package model

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

const (
	noteTitleMaxLength    = 200
	noteBodyMaxLength     = 20000
	noteParentIDMaxLength = 64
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

// ValidateNote trims the title and validates n in place. An empty title is
// allowed (clients show it as untitled). The parent is not required to exist:
// offline pushes can deliver a child before its parent, or after another
// device deleted the parent, and clients show such pages at the root.
func ValidateNote(n *Note) error {
	n.Title = strings.TrimSpace(n.Title)
	if utf8.RuneCountInString(n.Title) > noteTitleMaxLength {
		return fmt.Errorf("title must be %d characters or fewer", noteTitleMaxLength)
	}
	if utf8.RuneCountInString(n.Body) > noteBodyMaxLength {
		return fmt.Errorf("body must be %d characters or fewer", noteBodyMaxLength)
	}
	if n.ParentID != nil {
		switch {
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
