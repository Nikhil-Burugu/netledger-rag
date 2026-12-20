// Package discovery keeps what NetLedger finds when it looks at production: Azure now, the on-prem
// network later. A scan is saved as found, not as a commit, and replaces the one before it.
package discovery

import (
	"context"
	"errors"
	"net/netip"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Network is one address range found in production, such as a VNet's address space or a subnet.
type Network struct {
	CIDR        netip.Prefix `json:"cidr"`
	Kind        string       `json:"kind"` // vnet or subnet
	Name        string       `json:"name"`
	Place       string       `json:"place"`       // where it lives, such as its VNet; same place means same network
	Description string       `json:"description"` // where to find it, in plain English
}

// Scan is the last look at one source.
type Scan struct {
	ScannedAt time.Time
	Networks  []Network
}

// Save stores a scan of a source ("azure" or "on-prem") in place of the one before it.
func Save(ctx context.Context, db *pgxpool.Pool, source string, networks []Network) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `DELETE FROM scans WHERE source = $1`, source); err != nil {
		return err
	}
	var id int64
	if err := tx.QueryRow(ctx, `INSERT INTO scans (source) VALUES ($1) RETURNING id`, source).Scan(&id); err != nil {
		return err
	}
	rows := make([][]any, len(networks))
	for i, n := range networks {
		rows[i] = []any{id, n.CIDR, n.Kind, n.Name, n.Place, n.Description}
	}
	columns := []string{"scan_id", "cidr", "kind", "name", "place", "description"}
	if _, err := tx.CopyFrom(ctx, pgx.Identifier{"scan_networks"}, columns, pgx.CopyFromRows(rows)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Latest returns the last scan of a source, or nil if it has never been scanned.
func Latest(ctx context.Context, db *pgxpool.Pool, source string) (*Scan, error) {
	var id int64
	var scan Scan
	err := db.QueryRow(ctx, `SELECT id, scanned_at FROM scans WHERE source = $1`, source).Scan(&id, &scan.ScannedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := db.Query(ctx, `SELECT cidr, kind, name, place, description FROM scan_networks WHERE scan_id = $1 ORDER BY cidr`, id)
	if err != nil {
		return nil, err
	}
	scan.Networks, err = pgx.CollectRows(rows, pgx.RowToStructByPos[Network])
	return &scan, err
}
