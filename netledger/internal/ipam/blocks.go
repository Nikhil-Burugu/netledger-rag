// Adding, changing and removing blocks inside a commit.
// A new block always lands under the smallest existing block that holds it,
// and blocks that fit inside the new one move under it. Removing a block removes the blocks inside it too.
package ipam

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

// fields are a block's values, checked and ready to write to the database.
type fields struct {
	name, state, visibility, usage, owner, description string
	siteID                                             *int64
	location, gateway, vlanType                        *string
	vlan                                               *int
}

func addBlock(ctx context.Context, tx pgx.Tx, b *Block) (ChangeRecord, error) {
	if b == nil {
		return ChangeRecord{}, errors.New("The new block's values are missing.")
	}
	prefix, err := ParseBlockCIDR(b.CIDR)
	if err != nil {
		return ChangeRecord{}, err
	}
	cidr := prefix.String()
	f, err := checkFields(ctx, tx, b, cidr)
	if err != nil {
		return ChangeRecord{}, err
	}

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM blocks WHERE cidr = $1::cidr)`, cidr).Scan(&exists); err != nil {
		return ChangeRecord{}, err
	}
	if exists {
		return ChangeRecord{}, fmt.Errorf("%s already exists.", cidr)
	}

	var parentID *int64
	err = tx.QueryRow(ctx, `SELECT id FROM blocks WHERE cidr >> $1::cidr ORDER BY masklen(cidr) DESC LIMIT 1`, cidr).Scan(&parentID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return ChangeRecord{}, err
	}

	var id int64
	err = tx.QueryRow(ctx, `
		INSERT INTO blocks (cidr, parent_id, name, state, site_id, location, visibility, usage, owner, vlan, vlan_type, gateway, description)
		VALUES ($1::cidr, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::inet, $13)
		RETURNING id`,
		cidr, parentID, f.name, f.state, f.siteID, f.location, f.visibility, f.usage, f.owner, f.vlan, f.vlanType, f.gateway, f.description).Scan(&id)
	if err != nil {
		return ChangeRecord{}, err
	}

	// Blocks that sat directly under the same parent and fit inside the new block now sit under it.
	_, err = tx.Exec(ctx, `UPDATE blocks SET parent_id = $1 WHERE parent_id IS NOT DISTINCT FROM $2 AND cidr << $3::cidr`, id, parentID, cidr)
	if err != nil {
		return ChangeRecord{}, err
	}
	return record(ctx, tx, "add-block", cidr, nil)
}

func changeBlock(ctx context.Context, tx pgx.Tx, cidrText string, b *Block) (ChangeRecord, error) {
	if b == nil {
		return ChangeRecord{}, errors.New("The block's new values are missing.")
	}
	before, cidr, err := existing(ctx, tx, cidrText)
	if err != nil {
		return ChangeRecord{}, err
	}
	f, err := checkFields(ctx, tx, b, cidr)
	if err != nil {
		return ChangeRecord{}, err
	}
	_, err = tx.Exec(ctx, `
		UPDATE blocks SET name = $2, state = $3, site_id = $4, location = $5, visibility = $6, usage = $7,
		       owner = $8, vlan = $9, vlan_type = $10, gateway = $11::inet, description = $12
		WHERE cidr = $1::cidr`,
		cidr, f.name, f.state, f.siteID, f.location, f.visibility, f.usage, f.owner, f.vlan, f.vlanType, f.gateway, f.description)
	if err != nil {
		return ChangeRecord{}, err
	}
	return record(ctx, tx, "change-block", cidr, before)
}

// removeBlock removes a block and every block inside it. Each one goes in the commit log, the block itself first.
func removeBlock(ctx context.Context, tx pgx.Tx, cidrText string) ([]ChangeRecord, error) {
	_, cidr, err := existing(ctx, tx, cidrText)
	if err != nil {
		return nil, err
	}
	// In address order the block comes first, then the blocks inside it.
	rows, err := tx.Query(ctx, `SELECT `+blockColumns+` WHERE b.cidr <<= $1::cidr ORDER BY b.cidr`, cidr)
	if err != nil {
		return nil, err
	}
	blocks, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Block, error) { return scanBlock(row) })
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM blocks WHERE cidr <<= $1::cidr`, cidr); err != nil {
		return nil, err
	}

	records := []ChangeRecord{}
	for _, b := range blocks {
		before, err := json.Marshal(b)
		if err != nil {
			return nil, err
		}
		records = append(records, ChangeRecord{Action: "remove-block", Subject: b.CIDR, Before: before})
	}
	return records, nil
}

// existing finds a block to change or remove, and returns its values as they are now.
func existing(ctx context.Context, tx pgx.Tx, cidrText string) (json.RawMessage, string, error) {
	prefix, err := ParseBlockCIDR(cidrText)
	if err != nil {
		return nil, "", err
	}
	cidr := prefix.String()
	block, err := OneBlock(ctx, tx, cidr)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", fmt.Errorf("%s does not exist. Someone may have removed it; reload the screen.", cidr)
	}
	if err != nil {
		return nil, "", err
	}
	before, err := json.Marshal(block)
	return before, cidr, err
}

// record reads the block as it is now and returns the change for the commit log.
func record(ctx context.Context, tx pgx.Tx, action, cidr string, before json.RawMessage) (ChangeRecord, error) {
	block, err := OneBlock(ctx, tx, cidr)
	if err != nil {
		return ChangeRecord{}, err
	}
	after, err := json.Marshal(block)
	return ChangeRecord{Action: action, Subject: cidr, Before: before, After: after}, err
}

// checkFields checks a block's values and turns them into what the database stores.
func checkFields(ctx context.Context, tx pgx.Tx, b *Block, cidr string) (fields, error) {
	f := fields{
		name:        strings.TrimSpace(b.Name),
		state:       orDefault(b.State, "used"),
		visibility:  orDefault(b.Visibility, "private"),
		usage:       orDefault(b.Usage, "internal"),
		owner:       strings.TrimSpace(b.Owner),
		description: strings.TrimSpace(b.Description),
		location:    b.Location,
		vlan:        b.VLAN,
	}
	vlanType := ""
	if b.VLANType != nil {
		vlanType = strings.TrimSpace(*b.VLANType)
	}
	switch {
	case f.name == "":
		return f, fmt.Errorf("Give %s a name.", cidr)
	case f.state != "used" && f.state != "reserved":
		return f, fmt.Errorf("The state of %s must be used or reserved.", cidr)
	case f.visibility != "private" && f.visibility != "public":
		return f, fmt.Errorf("%s must be private or public.", cidr)
	case f.usage != "internal" && f.usage != "external":
		return f, fmt.Errorf("%s must be internal or external.", cidr)
	case f.location != nil && *f.location != "azure" && *f.location != "on-prem":
		return f, fmt.Errorf("Where %s lives must be Azure or on-prem.", cidr)
	case f.vlan != nil && (*f.vlan < 1 || *f.vlan > 4094):
		return f, fmt.Errorf("The VLAN of %s must be between 1 and 4094.", cidr)
	case vlanType != "" && f.vlan == nil:
		return f, fmt.Errorf("%s is marked as a %s VLAN but has no VLAN number.", cidr, vlanType)
	}

	prefix, _ := ParseBlockCIDR(cidr)
	gateway, err := ParseGateway(b.Gateway, prefix)
	if err != nil {
		return f, err
	}
	f.gateway = gateway

	if b.Site != nil && strings.TrimSpace(*b.Site) != "" {
		var id int64
		err := tx.QueryRow(ctx, `SELECT id FROM sites WHERE name = $1`, strings.TrimSpace(*b.Site)).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return f, fmt.Errorf("There is no site called %q. Add the site first.", *b.Site)
		}
		if err != nil {
			return f, err
		}
		f.siteID = &id
	}

	if vlanType != "" {
		saved, err := savedVLANType(ctx, tx, vlanType)
		if errors.Is(err, pgx.ErrNoRows) {
			return f, fmt.Errorf("There is no VLAN type called %q. Add it first.", vlanType)
		}
		if err != nil {
			return f, err
		}
		f.vlanType = &saved
	}
	return f, nil
}

func orDefault(value, fallback string) string {
	if v := strings.TrimSpace(value); v != "" {
		return v
	}
	return fallback
}
