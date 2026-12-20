package main

import (
	"context"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
	"netledger/internal/ipam"
)

// Only the isolated Week 2 Compose service opts in. Never overwrite existing allocations.
func expandDemo(ctx context.Context, db *pgxpool.Pool) error {
	if os.Getenv("NETLEDGER_WEEK2_DEMO") != "true" || db.Config().ConnConfig.Database != "netledger_week2" {
		return nil
	}
	var done bool
	if err := db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM demo_migrations WHERE name='expanded-v1')").Scan(&done); err != nil || done {
		return err
	}
	apply := func(message string, changes ...ipam.Change) error {
		_, err := ipam.Apply(ctx, db, "Week 2 demo", ipam.CommitRequest{Message: message, Changes: changes})
		return err
	}
	exists := func(query string, value string) (bool, error) {
		var present bool
		err := db.QueryRow(ctx, query, value).Scan(&present)
		return present, err
	}
	if ok, err := exists("SELECT EXISTS(SELECT 1 FROM sites WHERE name=$1)", "Azure West"); err != nil {
		return err
	} else if !ok {
		if err := apply("Register the recovery region", ipam.Change{Action: "add-site", Site: &ipam.Site{Name: "Azure West", Code: "AZW", Kind: "azure region"}}); err != nil {
			return err
		}
	}
	if ok, err := exists("SELECT EXISTS(SELECT 1 FROM vlan_types WHERE lower(name)=lower($1))", "CCTV"); err != nil {
		return err
	} else if !ok {
		if err := apply("Register the camera VLAN type", ipam.Change{Action: "add-vlan-type", VLANType: "CCTV"}); err != nil {
			return err
		}
	}
	type sample struct{ cidr, name, site, location, owner, description, message string }
	for _, entry := range []sample{
		{"172.24.10.0/24", "Branch North CCTV", "Branch North", "on-prem", "Physical Security", "IP cameras for office expansion.", "CHG-10452 Deploy CCTV for the Branch North office expansion"},
		{"172.16.4.0/24", "Application servers", "DC East", "on-prem", "Application Operations", "Internal application hosts.", "CHG-10453 Separate the application tier"},
		{"172.16.18.0/24", "Storage fabric", "DC East", "on-prem", "Storage Operations", "Replication storage interfaces.", "CHG-10454 Isolate storage replication"},
		{"172.17.5.0/24", "Disaster recovery", "DC West", "on-prem", "Resilience Engineering", "Standby application servers.", "CHG-10455 Expand the disaster recovery environment"},
		{"10.80.8.0/24", "Billing databases", "Azure East", "azure", "Database Engineering", "Private billing database services.", "CHG-10456 Separate database services"},
		{"10.90.10.0/24", "Recovery application", "Azure West", "azure", "Cloud Network Ops", "Azure West backup service.", "CHG-10457 Reserve a dedicated backup service network"},
	} {
		if ok, err := exists("SELECT EXISTS(SELECT 1 FROM blocks WHERE cidr=$1::cidr)", entry.cidr); err != nil {
			return err
		} else if ok {
			continue
		}
		b := &ipam.Block{CIDR: entry.cidr, Name: entry.name, Site: &entry.site, Location: &entry.location, State: "used", Owner: entry.owner, Description: entry.description}
		if entry.name == "Branch North CCTV" {
			vlan, kind, gateway := 210, "CCTV", "172.24.10.1"
			b.VLAN, b.VLANType, b.Gateway = &vlan, &kind, &gateway
		}
		if err := apply(entry.message, ipam.Change{Action: "add-block", Block: b}); err != nil {
			return err
		}
	}
	_, err := db.Exec(ctx, "INSERT INTO demo_migrations(name) VALUES ('expanded-v1') ON CONFLICT DO NOTHING")
	return err
}
