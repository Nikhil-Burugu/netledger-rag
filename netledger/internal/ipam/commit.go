// Saving a commit. Every change in it is checked and written together, or none of them are.
package ipam

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Apply saves the changes as one commit, with the author and message recorded in the commit log.
func Apply(ctx context.Context, db *pgxpool.Pool, author string, req CommitRequest) (Commit, error) {
	message := strings.TrimSpace(req.Message)
	if message == "" {
		return Commit{}, &CommitError{Index: -1, Reason: "Write a commit message saying why."}
	}
	if len(req.Changes) == 0 {
		return Commit{}, &CommitError{Index: -1, Reason: "There are no changes to commit."}
	}

	tx, err := db.Begin(ctx)
	if err != nil {
		return Commit{}, err
	}
	defer tx.Rollback(ctx)

	commit := Commit{Message: message, Author: author, Changes: []ChangeRecord{}}
	err = tx.QueryRow(ctx, `INSERT INTO commits (message, author) VALUES ($1, $2) RETURNING id, created_at`,
		message, author).Scan(&commit.ID, &commit.CreatedAt)
	if err != nil {
		return Commit{}, err
	}

	for i, change := range req.Changes {
		records, err := applyChange(ctx, tx, change)
		if err != nil {
			return Commit{}, &CommitError{Index: i, Reason: err.Error()}
		}
		for _, record := range records {
			_, err = tx.Exec(ctx, `INSERT INTO commit_changes (commit_id, action, subject, before, after) VALUES ($1, $2, $3, $4, $5)`,
				commit.ID, record.Action, record.Subject, record.Before, record.After)
			if err != nil {
				return Commit{}, err
			}
		}
		commit.Changes = append(commit.Changes, records...)
	}

	if err := tx.Commit(ctx); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23P01" {
			return Commit{}, &CommitError{Index: -1, Reason: "Two blocks would overlap. Reload the screen and try again."}
		}
		return Commit{}, err
	}
	return commit, nil
}

// applyChange makes one change and returns its lines for the commit log: one line, or one per block
// when a removed block had blocks inside it.
func applyChange(ctx context.Context, tx pgx.Tx, change Change) ([]ChangeRecord, error) {
	switch change.Action {
	case "add-block":
		return one(addBlock(ctx, tx, change.Block))
	case "change-block":
		return one(changeBlock(ctx, tx, change.CIDR, change.Block))
	case "remove-block":
		return removeBlock(ctx, tx, change.CIDR)
	case "add-site":
		return one(addSite(ctx, tx, change.Site))
	case "add-vlan-type":
		return one(addVLANType(ctx, tx, change.VLANType))
	default:
		return nil, fmt.Errorf("%q is not a change NetLedger knows.", change.Action)
	}
}

// one turns a single commit log line into a list, for applyChange.
func one(record ChangeRecord, err error) ([]ChangeRecord, error) {
	return []ChangeRecord{record}, err
}
