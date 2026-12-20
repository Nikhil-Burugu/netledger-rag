// Adding a site inside a commit. (Changing and removing sites arrive with the Sites tab.)
package ipam

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

// SiteKinds are the kinds of site NetLedger knows.
var SiteKinds = []string{"office", "data center", "azure region", "other"}

func addSite(ctx context.Context, tx pgx.Tx, s *Site) (ChangeRecord, error) {
	if s == nil {
		return ChangeRecord{}, errors.New("The new site's values are missing.")
	}
	site := Site{
		Name:  strings.TrimSpace(s.Name),
		Code:  strings.TrimSpace(s.Code),
		Kind:  orDefault(s.Kind, "office"),
		Notes: strings.TrimSpace(s.Notes),
	}
	if site.Name == "" {
		return ChangeRecord{}, errors.New("Give the site a name.")
	}
	if !knownKind(site.Kind) {
		return ChangeRecord{}, fmt.Errorf("A site must be one of: %s.", strings.Join(SiteKinds, ", "))
	}

	var taken bool
	err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM sites WHERE name = $1 OR (code = $2 AND $2 <> ''))`, site.Name, site.Code).Scan(&taken)
	if err != nil {
		return ChangeRecord{}, err
	}
	if taken {
		return ChangeRecord{}, fmt.Errorf("A site called %q (or with code %q) already exists.", site.Name, site.Code)
	}

	var code *string
	if site.Code != "" {
		code = &site.Code
	}
	if _, err := tx.Exec(ctx, `INSERT INTO sites (name, code, kind, notes) VALUES ($1, $2, $3, $4)`, site.Name, code, site.Kind, site.Notes); err != nil {
		return ChangeRecord{}, err
	}
	after, err := json.Marshal(site)
	return ChangeRecord{Action: "add-site", Subject: site.Name, After: after}, err
}

func knownKind(kind string) bool {
	for _, k := range SiteKinds {
		if k == kind {
			return true
		}
	}
	return false
}
