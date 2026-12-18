package model

import (
	"database/sql"
	"encoding/json"
	"time"
)

type User struct {
	UserID string `json:"user_id"`
	Email  string `json:"email"`
	Name   string `json:"name"`
	Role   string `json:"role"`
	Status string `json:"status"`
}

type AuthResponse struct {
	Token        string `json:"token"`
	User         User   `json:"user"`
	RefreshToken string `json:"refresh_token"`
}

type TaskList struct {
	UserID    string `json:"user_id"`
	ListID    string `json:"list_id"`
	Name      string `json:"name"`
	Color     string `json:"color"`
	Icon      string `json:"icon"`
	SortOrder int    `json:"sort_order"`
	UpdatedAt int64  `json:"updated_at"`
	TaskCount *int   `json:"task_count,omitempty"`
}

type Task struct {
	UserID      string         `json:"user_id"`
	ListID      sql.NullString `json:"list_id"`
	TaskID      string         `json:"task_id"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Priority    int            `json:"priority"`
	Status      string         `json:"status"`
	DueDate     *int64         `json:"due_date"`
	DueAllDay   bool           `json:"due_all_day"`
	DurationMs  *int64         `json:"duration_ms"`
	StartedAt   *int64         `json:"started_at"`
	ElapsedMs   int64          `json:"elapsed_ms"`
	CompletedAt *int64         `json:"completed_at"`
	SortOrder   int            `json:"sort_order"`
	UpdatedAt   int64          `json:"updated_at"`
	ListName    sql.NullString `json:"-"`
	ListColor   sql.NullString `json:"-"`
}

func (t Task) MarshalJSON() ([]byte, error) {
	type Alias Task
	return json.Marshal(&struct {
		Alias
		ListID    *string `json:"list_id"`
		ListName  *string `json:"list_name,omitempty"`
		ListColor *string `json:"list_color,omitempty"`
	}{
		Alias:     (Alias)(t),
		ListID:    nullStrPtr(t.ListID),
		ListName:  nullStrPtr(t.ListName),
		ListColor: nullStrPtr(t.ListColor),
	})
}

// UnmarshalJSON accepts list_id as a plain string, which sql.NullString cannot
// decode on its own. null and an empty string both mean no list; an absent
// list_id leaves the field as it was.
func (t *Task) UnmarshalJSON(data []byte) error {
	type Alias Task
	aux := struct {
		*Alias
		ListID *string `json:"list_id"`
	}{Alias: (*Alias)(t), ListID: nullStrPtr(t.ListID)}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}
	t.ListID = sql.NullString{}
	if aux.ListID != nil && *aux.ListID != "" {
		t.ListID = sql.NullString{String: *aux.ListID, Valid: true}
	}
	return nil
}

func nullStrPtr(ns sql.NullString) *string {
	if ns.Valid {
		return &ns.String
	}
	return nil
}

type Subtask struct {
	UserID    string `json:"user_id"`
	TaskID    string `json:"task_id"`
	SubtaskID string `json:"subtask_id"`
	Title     string `json:"title"`
	Completed bool   `json:"completed"`
	SortOrder int    `json:"sort_order"`
	UpdatedAt int64  `json:"updated_at"`
}

type Tag struct {
	UserID string `json:"user_id"`
	TagID  string `json:"tag_id"`
	Name   string `json:"name"`
	Color  string `json:"color"`
}

type TaskTag struct {
	UserID string `json:"user_id"`
	TaskID string `json:"task_id"`
	TagID  string `json:"tag_id"`
}

type TaskFull struct {
	Task
	Subtasks []Subtask `json:"subtasks"`
	Tags     []Tag     `json:"tags"`
}

// MarshalJSON is required because the embedded Task's MarshalJSON is promoted
// to TaskFull and would otherwise drop the subtasks and tags fields.
func (f TaskFull) MarshalJSON() ([]byte, error) {
	taskJSON, err := json.Marshal(f.Task)
	if err != nil {
		return nil, err
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(taskJSON, &fields); err != nil {
		return nil, err
	}

	subtasks := f.Subtasks
	if subtasks == nil {
		subtasks = []Subtask{}
	}
	tags := f.Tags
	if tags == nil {
		tags = []Tag{}
	}
	if fields["subtasks"], err = json.Marshal(subtasks); err != nil {
		return nil, err
	}
	if fields["tags"], err = json.Marshal(tags); err != nil {
		return nil, err
	}
	return json.Marshal(fields)
}

// UnmarshalJSON is required for the same reason as MarshalJSON: the embedded
// Task's UnmarshalJSON would be promoted and ignore subtasks and tags.
func (f *TaskFull) UnmarshalJSON(data []byte) error {
	if err := json.Unmarshal(data, &f.Task); err != nil {
		return err
	}
	var extra struct {
		Subtasks []Subtask `json:"subtasks"`
		Tags     []Tag     `json:"tags"`
	}
	if err := json.Unmarshal(data, &extra); err != nil {
		return err
	}
	f.Subtasks, f.Tags = extra.Subtasks, extra.Tags
	return nil
}

type DashboardSummary struct {
	Pending    int `json:"pending"`
	InProgress int `json:"in_progress"`
	Completed  int `json:"completed"`
	Overdue    int `json:"overdue"`
}

// Subscription is the stored entitlement row. ExpiresAt is null for a
// subscription that does not lapse.
type Subscription struct {
	Plan      string     `json:"plan"`
	Status    string     `json:"status"`
	StartedAt time.Time  `json:"started_at"`
	ExpiresAt *time.Time `json:"expires_at,omitempty"`
}

// PlanView is the entitlement a client needs to render: the plan that actually
// applies right now, its caps, and how much of each resource is used.
type PlanView struct {
	Plan     string         `json:"plan"`
	Limits   PlanLimits     `json:"limits"`
	Usage    PlanUsage      `json:"usage"`
	Upgrades map[string]int `json:"remaining"`
}

type PlanLimits struct {
	MaxTasks int `json:"max_tasks"`
	MaxLists int `json:"max_lists"`
	MaxTags  int `json:"max_tags"`
	MaxNotes int `json:"max_notes"`
}

type PlanUsage struct {
	ActiveTasks int `json:"active_tasks"`
	Lists       int `json:"lists"`
	Tags        int `json:"tags"`
	Notes       int `json:"notes"`
}
