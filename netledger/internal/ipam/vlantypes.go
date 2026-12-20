// VLAN types: what a block's VLAN carries, such as Data, Voice, Printer or IoT.
// The list grows with an add-vlan-type change inside a commit.
package ipam

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

// ListVLANTypes returns every VLAN type, in alphabetical order.
func ListVLANTypes(ctx context.Context, db Querier) ([]string, error) {
	rows, err := db.Query(ctx, `SELECT name FROM vlan_types ORDER BY lower(name)`)
	if err != nil {
		return nil, err
	}
	names, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if names == nil {
		names = []string{}
	}
	return names, err
}

func addVLANType(ctx context.Context, tx pgx.Tx, name string) (ChangeRecord, error) {
	name = strings.TrimSpace(name)
	switch {
	case name == "":
		return ChangeRecord{}, errors.New("Give the new VLAN type a name.")
	case len(name) > 40:
		return ChangeRecord{}, fmt.Errorf("The VLAN type %q is too long. Keep it to 40 characters.", name)
	}
	existing, err := savedVLANType(ctx, tx, name)
	if err == nil {
		return ChangeRecord{}, fmt.Errorf("The VLAN type %s already exists.", existing)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return ChangeRecord{}, err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO vlan_types (name) VALUES ($1)`, name); err != nil {
		return ChangeRecord{}, err
	}
	after, err := json.Marshal(map[string]string{"name": name})
	return ChangeRecord{Action: "add-vlan-type", Subject: name, After: after}, err
}

// savedVLANType finds a VLAN type whatever its capitals, and returns it as it is saved ("voice" finds "Voice").
func savedVLANType(ctx context.Context, db Querier, name string) (string, error) {
	var saved string
	err := db.QueryRow(ctx, `SELECT name FROM vlan_types WHERE lower(name) = lower($1)`, strings.TrimSpace(name)).Scan(&saved)
	return saved, err
}
