// Loads made-up sample sites and blocks into an empty NetLedger database, as one commit.
// Handy for a demo. Run it with: go run ./cmd/seed
// The integrated Week 2 demo also applies a one-time expansion to its private database.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"

	"netledger/internal/config"
	"netledger/internal/database"
	"netledger/internal/ipam"
)

func main() {
	if err := run(); err != nil {
		slog.Error("sample data not loaded", "error", err)
		os.Exit(1)
	}
}

func run() error {
	ctx := context.Background()
	cfg := config.Load()
	db, err := database.Connect(ctx, cfg.DatabaseURL())
	if err != nil {
		return err
	}
	defer db.Close()
	if err := database.Migrate(ctx, db); err != nil {
		return err
	}

	// An intentionally emptied demo must stay empty on restart.
	if os.Getenv("NETLEDGER_WEEK2_DEMO") == "true" {
		var initialized bool
		if err := db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM demo_migrations WHERE name='expanded-v1')").Scan(&initialized); err != nil || initialized {
			return err
		}
	}
	var count int
	if err := db.QueryRow(ctx, `SELECT count(*) FROM blocks`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return expandDemo(ctx, db)
	}

	commit, err := ipam.Apply(ctx, db, "sample data", ipam.CommitRequest{Message: "Load sample data for the demo", Changes: sampleChanges()})
	if err != nil {
		return err
	}
	fmt.Printf("Loaded %d sample sites and blocks as commit %d.\n", len(commit.Changes), commit.ID)
	return expandDemo(ctx, db)
}

func sampleChanges() []ipam.Change {
	site := func(name, code, kind string) ipam.Change {
		return ipam.Change{Action: "add-site", Site: &ipam.Site{Name: name, Code: code, Kind: kind}}
	}
	block := func(cidr, name, state, siteName, where string) ipam.Change {
		b := &ipam.Block{CIDR: cidr, Name: name, State: state}
		if siteName != "" {
			b.Site = &siteName
		}
		if where != "" {
			b.Location = &where
		}
		return ipam.Change{Action: "add-block", Block: b}
	}
	// vlan gives a sample block a VLAN number and what it carries, such as Data or Voice.
	vlan := func(c ipam.Change, number int, kind string) ipam.Change {
		c.Block.VLAN = &number
		c.Block.VLANType = &kind
		return c
	}
	// Keep the standalone Week 2 demo's IPAM records consistent with the synthetic graph.
	source := vlan(block("172.20.4.0/24", "Branch North users", "used", "Branch North", "on-prem"), 120, "Data")
	gateway := "172.20.4.1"
	source.Block.Owner, source.Block.Gateway = "Branch Network Ops", &gateway
	destination := block("10.80.6.0/24", "Billing application", "used", "Azure East", "azure")
	destination.Block.Owner = "Cloud Network Ops"
	return []ipam.Change{
		site("Headquarters", "HQ", "office"),
		site("DC East", "DCE", "data center"),
		site("DC West", "DCW", "data center"),
		site("Azure East US 2", "AZE2", "azure region"),
		site("Azure East", "AZE", "azure region"),
		site("Branch North", "BRN", "office"),
		site("Branch South", "BRS", "office"),
		{Action: "add-vlan-type", VLANType: "Printer"}, // Data and Voice are there from the start

		block("172.16.0.0/12", "Private space", "used", "", ""),
		block("172.16.0.0/16", "Data center east", "used", "DC East", "on-prem"),
		block("172.16.0.0/20", "Servers", "used", "DC East", "on-prem"),
		block("172.16.16.0/20", "Storage", "used", "DC East", "on-prem"),
		block("172.16.64.0/18", "Held for growth", "reserved", "DC East", "on-prem"),
		block("172.17.0.0/16", "Data center west", "used", "DC West", "on-prem"),
		block("172.17.0.0/20", "Servers", "used", "DC West", "on-prem"),
		block("172.18.0.0/15", "Azure East US 2", "used", "Azure East US 2", "azure"),
		block("172.18.0.0/22", "vnet-hub", "used", "Azure East US 2", "azure"),
		block("172.18.4.0/22", "vnet-apps", "used", "Azure East US 2", "azure"),
		block("172.18.8.0/22", "vnet-web", "used", "Azure East US 2", "azure"),
		block("172.18.12.0/22", "vnet-shared", "used", "Azure East US 2", "azure"),
		block("10.80.0.0/16", "Azure regional allocation", "used", "Azure East", "azure"),
		destination,
		block("172.20.0.0/16", "Regional allocation", "used", "", "on-prem"),
		source,
		vlan(block("172.20.5.0/24", "Floor 3 printers", "used", "Headquarters", "on-prem"), 305, "Printer"),
		vlan(block("172.20.6.0/24", "Floor 3 phones", "used", "Headquarters", "on-prem"), 306, "Voice"),
		block("172.20.128.0/17", "Held for the new data hall", "reserved", "Headquarters", "on-prem"),
		block("172.24.0.0/16", "Branch offices", "used", "", "on-prem"),
		vlan(block("172.24.0.0/24", "Branch North data", "used", "Branch North", "on-prem"), 110, "Data"),
		vlan(block("172.24.1.0/24", "Branch North voice", "used", "Branch North", "on-prem"), 120, "Voice"),
		vlan(block("172.24.2.0/24", "Branch South data", "used", "Branch South", "on-prem"), 110, "Data"),
		vlan(block("172.24.3.0/24", "Branch South voice", "used", "Branch South", "on-prem"), 120, "Voice"),
		block("192.168.0.0/16", "Labs and testing", "used", "", ""),
		block("192.168.10.0/24", "Network lab", "used", "Headquarters", "on-prem"),
		block("2001:db8::/32", "IPv6 documentation range (sample)", "used", "", ""),
		block("2001:db8:100::/48", "Headquarters IPv6", "used", "Headquarters", "on-prem"),
	}
}
