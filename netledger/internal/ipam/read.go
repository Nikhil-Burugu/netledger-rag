// Reading IPAM data from the database: blocks, sites and the commit log.
package ipam

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
)

// Querier is anything that can run a query: the connection pool, or a commit in progress.
type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

const blockColumns = `
	b.cidr::text, p.cidr::text, b.name, b.state, s.name, b.location, b.visibility, b.usage,
	b.owner, b.vlan, b.vlan_type, host(b.gateway), b.description
	FROM blocks b
	LEFT JOIN blocks p ON p.id = b.parent_id
	LEFT JOIN sites s ON s.id = b.site_id`

func scanBlock(row pgx.Row) (Block, error) {
	var b Block
	err := row.Scan(&b.CIDR, &b.Parent, &b.Name, &b.State, &b.Site, &b.Location, &b.Visibility, &b.Usage,
		&b.Owner, &b.VLAN, &b.VLANType, &b.Gateway, &b.Description)
	return b, err
}

// ListBlocks returns every block, IPv4 first, in address order.
func ListBlocks(ctx context.Context, db Querier) ([]Block, error) {
	rows, err := db.Query(ctx, `SELECT `+blockColumns+` ORDER BY family(b.cidr), b.cidr`)
	if err != nil {
		return nil, err
	}
	blocks, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Block, error) { return scanBlock(row) })
	if blocks == nil {
		blocks = []Block{}
	}
	return blocks, err
}

// OneBlock returns a single block by its CIDR.
func OneBlock(ctx context.Context, db Querier, cidr string) (Block, error) {
	return scanBlock(db.QueryRow(ctx, `SELECT `+blockColumns+` WHERE b.cidr = $1::cidr`, cidr))
}

// ListSites returns every site with the number of blocks that belong to it.
func ListSites(ctx context.Context, db Querier) ([]Site, error) {
	rows, err := db.Query(ctx, `
		SELECT s.name, COALESCE(s.code, ''), s.kind, s.notes, count(b.id)
		FROM sites s
		LEFT JOIN blocks b ON b.site_id = s.id
		GROUP BY s.id
		ORDER BY s.name`)
	if err != nil {
		return nil, err
	}
	sites, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Site, error) {
		var s Site
		err := row.Scan(&s.Name, &s.Code, &s.Kind, &s.Notes, &s.Blocks)
		return s, err
	})
	if sites == nil {
		sites = []Site{}
	}
	return sites, err
}

// ListCommits returns the newest commits first, each with its changes.
func ListCommits(ctx context.Context, db Querier, limit int) ([]Commit, error) {
	rows, err := db.Query(ctx, `
		SELECT c.id, c.message, c.author, c.created_at,
		       COALESCE(json_agg(json_build_object(
		           'action', ch.action, 'subject', ch.subject, 'before', ch.before, 'after', ch.after
		       ) ORDER BY ch.id) FILTER (WHERE ch.id IS NOT NULL), '[]')
		FROM commits c
		LEFT JOIN commit_changes ch ON ch.commit_id = c.id
		GROUP BY c.id
		ORDER BY c.id DESC
		LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	commits, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Commit, error) {
		var c Commit
		var changes []byte
		if err := row.Scan(&c.ID, &c.Message, &c.Author, &c.CreatedAt, &changes); err != nil {
			return c, err
		}
		return c, json.Unmarshal(changes, &c.Changes)
	})
	if commits == nil {
		commits = []Commit{}
	}
	return commits, err
}
