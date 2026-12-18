package model

import (
	"strings"
	"testing"
)

func ptr(s string) *string { return &s }

func TestValidateNote(t *testing.T) {
	tests := []struct {
		name    string
		note    Note
		wantErr bool
	}{
		{name: "empty title is fine", note: Note{NoteID: "n1"}},
		{name: "title of 200 characters", note: Note{NoteID: "n1", Title: strings.Repeat("a", 200)}},
		{name: "title of 201 characters", note: Note{NoteID: "n1", Title: strings.Repeat("a", 201)}, wantErr: true},
		{name: "title counts characters, not bytes", note: Note{NoteID: "n1", Title: strings.Repeat("ñ", 200)}},
		{name: "body of 20000 two-byte characters", note: Note{NoteID: "n1", Body: strings.Repeat("ñ", 20000)}},
		{name: "body of 20001 characters", note: Note{NoteID: "n1", Body: strings.Repeat("a", 20001)}, wantErr: true},
		{name: "parent is the note itself", note: Note{NoteID: "n1", ParentID: ptr("n1")}, wantErr: true},
		{name: "parent id too long", note: Note{NoteID: "n1", ParentID: ptr(strings.Repeat("p", 65))}, wantErr: true},
		{name: "NUL in the body", note: Note{NoteID: "n1", Body: "a\x00b"}, wantErr: true},
		{name: "NUL in the title", note: Note{NoteID: "n1", Title: "a\x00b"}, wantErr: true},
		{name: "NUL in the parent id", note: Note{NoteID: "n1", ParentID: ptr("p\x00")}, wantErr: true},
		{name: "note id of 64 characters", note: Note{NoteID: strings.Repeat("i", 64)}},
		{name: "note id of 65 characters", note: Note{NoteID: strings.Repeat("i", 65)}, wantErr: true},
		{name: "parent that does not exist is accepted", note: Note{NoteID: "n1", ParentID: ptr("gone")}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			n := tt.note
			if err := ValidateNote(&n); (err != nil) != tt.wantErr {
				t.Errorf("ValidateNote() error = %v, wantErr %v", err, tt.wantErr)
			}
		})
	}
}

func TestValidateNoteNormalizes(t *testing.T) {
	n := Note{NoteID: "n1", Title: "  Hola ", Body: "\n texto \n", ParentID: ptr("")}
	if err := ValidateNote(&n); err != nil {
		t.Fatal(err)
	}
	if n.Title != "Hola" {
		t.Errorf("title = %q, want it trimmed", n.Title)
	}
	if n.Body != "\n texto \n" {
		t.Errorf("body = %q, want it kept as typed", n.Body)
	}
	if n.ParentID != nil {
		t.Errorf("an empty parent id must become nil, got %q", *n.ParentID)
	}
}
