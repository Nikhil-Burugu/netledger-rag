// Checks the comparison against a small made-up Azure with one of each kind of difference.
package reconcile

import (
	"maps"
	"net/netip"
	"testing"

	"netledger/internal/discovery"
	"netledger/internal/ipam"
)

func TestCompare(t *testing.T) {
	text := func(s string) *string { return &s }
	blocks := []ipam.Block{
		{CIDR: "172.16.0.0/12", Name: "Private space", State: "used"},
		{CIDR: "172.18.0.0/15", Name: "Azure East US 2", State: "used", Site: text("Azure East US 2"), Location: text("azure"), Owner: "Cloud", Visibility: "private", Usage: "internal"},
		{CIDR: "172.18.0.0/22", Name: "vnet-hub", State: "used", Location: text("azure")},
		{CIDR: "172.18.8.0/22", Name: "vnet-web", State: "used", Location: text("azure")},
		{CIDR: "172.18.12.0/22", Name: "vnet-apps", State: "reserved", Location: text("azure")},
		{CIDR: "172.20.0.0/16", Name: "Headquarters", State: "used", Location: text("on-prem")},
	}
	network := func(cidr, kind, name, place string) discovery.Network {
		return discovery.Network{CIDR: netip.MustParsePrefix(cidr), Kind: kind, Name: name, Place: place, Description: "Azure " + kind + " " + name}
	}
	found := []discovery.Network{
		network("172.18.0.0/22", "vnet", "vnet-hub", "hub"),      // matches
		network("172.18.1.0/24", "subnet", "snet-shared", "hub"), // missing
		network("172.18.12.0/22", "vnet", "vnet-apps", "apps"),   // differs: reserved in IPAM
		network("172.18.16.0/22", "vnet", "vnet-data", "data"),   // missing
		network("172.18.16.0/22", "subnet", "snet-all", "data"),  // the same range in the same VNet: one network
		network("10.0.0.0/16", "vnet", "vnet-sandbox-a", "a"),    // conflict: the same range in two VNets
		network("10.0.0.0/16", "vnet", "vnet-sandbox-b", "b"),
		network("172.20.200.0/24", "vnet", "vnet-legacy", "legacy"), // conflict: inside on-prem Headquarters
	}

	matches, diffs := Compare(blocks, found, "azure")

	kinds := map[string]string{}
	for _, d := range diffs {
		kinds[d.CIDR] = d.Kind
	}
	want := map[string]string{
		"10.0.0.0/16": "conflict", "172.18.1.0/24": "missing", "172.18.8.0/22": "not-found",
		"172.18.12.0/22": "differs", "172.18.16.0/22": "missing", "172.20.200.0/24": "conflict",
	}
	if matches != 1 || !maps.Equal(kinds, want) {
		t.Fatalf("got %d matches and %v, want 1 match and %v", matches, kinds, want)
	}
	if diffs[0].CIDR != "10.0.0.0/16" || diffs[len(diffs)-1].CIDR != "172.20.200.0/24" {
		t.Errorf("differences are not in address order: first %s, last %s", diffs[0].CIDR, diffs[len(diffs)-1].CIDR)
	}

	for _, d := range diffs {
		switch d.CIDR {
		case "172.18.16.0/22": // takes the VNet's name, and the site and owner of the block it goes in
			b := d.Change.Block
			if d.Change.Action != "add-block" || b.Name != "vnet-data" || *b.Site != "Azure East US 2" || b.Owner != "Cloud" || *b.Location != "azure" || b.State != "used" {
				t.Errorf("172.18.16.0/22 would be added as %+v", b)
			}
		case "172.18.12.0/22":
			if d.Change.Action != "change-block" || d.Change.Block.State != "used" {
				t.Errorf("172.18.12.0/22 would change to %+v", d.Change.Block)
			}
		case "10.0.0.0/16", "172.20.200.0/24", "172.18.8.0/22":
			if d.Change != nil {
				t.Errorf("%s needs a person, but Reconcile would %s it", d.CIDR, d.Change.Action)
			}
		}
	}
}
