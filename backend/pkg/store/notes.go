package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"planner/pkg/model"
)

const noteColumns = `user_id, note_id, parent_id, title, body, created_at, updated_at`

func scanNote(row pgx.Row) (model.Note, error) {
	var n model.Note
	err := row.Scan(&n.UserID, &n.NoteID, &n.ParentID, &n.Title, &n.Body, &n.CreatedAt, &n.UpdatedAt)
	return n, err
}

// ListNotes returns the user's live notes in creation order, without their
// bodies: the page tree needs titles and parents, not text.
func (s *Store) ListNotes(userID string) ([]model.NoteSummary, error) {
	rows, err := s.pool.Query(context.Background(),
		`SELECT user_id, note_id, parent_id, title, created_at, updated_at
		 FROM notes WHERE user_id = $1 AND deleted = 0 ORDER BY created_at, note_id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []model.NoteSummary
	for rows.Next() {
		var n model.NoteSummary
		if err := rows.Scan(&n.UserID, &n.NoteID, &n.ParentID, &n.Title, &n.CreatedAt, &n.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, n)
	}
	return items, rows.Err()
}

func (s *Store) GetNote(userID, noteID string) (model.Note, error) {
	return scanNote(s.pool.QueryRow(context.Background(),
		`SELECT `+noteColumns+` FROM notes WHERE user_id = $1 AND note_id = $2 AND deleted = 0`,
		userID, noteID))
}

func (s *Store) CreateNote(userID string, n model.Note) (model.Note, error) {
	n.UserID = userID
	if n.NoteID == "" {
		n.NoteID = genID("note")
	}
	n.CreatedAt = time.Now().UnixMilli()
	n.UpdatedAt = n.CreatedAt
	tag, err := s.pool.Exec(context.Background(),
		`INSERT INTO notes (user_id, note_id, parent_id, title, body, created_at, updated_at, deleted)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
		 ON CONFLICT (note_id) DO NOTHING`,
		n.UserID, n.NoteID, n.ParentID, n.Title, n.Body, n.CreatedAt, n.UpdatedAt)
	return n, createResult(tag, err)
}

// ReplayNote returns the caller's live note with this ID, ErrNotFound if no
// such note exists, or ErrConflict if the ID is another user's or deleted.
func (s *Store) ReplayNote(userID, noteID string) (model.Note, error) {
	if err := s.checkReplay("notes", "note_id", noteID, userID); err != nil {
		return model.Note{}, err
	}
	return s.GetNote(userID, noteID)
}

// UpdateNote replaces the title, body and parent of a live note.
func (s *Store) UpdateNote(userID string, n model.Note) error {
	tag, err := s.pool.Exec(context.Background(),
		`UPDATE notes SET parent_id = $3, title = $4, body = $5, updated_at = $6
		 WHERE user_id = $1 AND note_id = $2 AND deleted = 0`,
		userID, n.NoteID, n.ParentID, n.Title, n.Body, time.Now().UnixMilli())
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// DeleteNote tombstones a live note and every page below it, so a pull
// reports the whole subtree as deleted. UNION (not UNION ALL) in the walk
// makes it stop on a parent cycle left by two devices moving pages at once.
func (s *Store) DeleteNote(userID, noteID string) error {
	tag, err := s.pool.Exec(context.Background(),
		`WITH RECURSIVE subtree(note_id) AS (
		     SELECT note_id FROM notes WHERE user_id = $1 AND note_id = $2 AND deleted = 0
		   UNION
		     SELECT n.note_id FROM notes n JOIN subtree s ON n.parent_id = s.note_id
		      WHERE n.user_id = $1 AND n.deleted = 0
		 )
		 UPDATE notes SET deleted = 1, updated_at = $3
		  WHERE user_id = $1 AND note_id IN (SELECT note_id FROM subtree)`,
		userID, noteID, time.Now().UnixMilli())
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// NoteUsage is the pair of note counts a create needs: Active is what the
// Free-plan cap compares against, Total (tombstones included) the ceiling.
type NoteUsage struct {
	Active int
	Total  int
}

func (s *Store) CountNotesUsage(userID string) (NoteUsage, error) {
	var u NoteUsage
	err := s.pool.QueryRow(context.Background(),
		`SELECT COUNT(*) FILTER (WHERE deleted = 0), COUNT(*) FROM notes WHERE user_id = $1`, userID,
	).Scan(&u.Active, &u.Total)
	return u, err
}
