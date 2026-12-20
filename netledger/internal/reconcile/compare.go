// Package reconcile compares what is live in production with what IPAM says, and works out the change
// that would bring IPAM in line for each difference. It only proposes: Reconcile on the screen sends
// the changes you pick as a normal commit, so they show in the commit log.
package reconcile

import (
	"cmp"
	"fmt"
	"net/netip"
	"slices"
	"strings"

	"netledger/internal/discovery"
	"netledger/internal/ipam"
)

// Difference is one place where production and IPAM disagree.
type Difference struct {
	Kind   string              `json:"kind"` // missing (from IPAM), differs, not-found (in production) or conflict
	CIDR   string              `json:"cidr"`
	Found  []discovery.Network `json:"found"`  // what production has at this address
	Block  *ipam.Block         `json:"block"`  // what IPAM has at this address, if anything
	Reason string              `json:"reason"` // in plain English
	Change *ipam.Change        `json:"change"` // what Reconcile would commit; empty when a person has to decide

	prefix netip.Prefix
}

// held is an IPAM block with its address range read.
type held struct {
	prefix netip.Prefix
	block  ipam.Block
}

// Compare lines up a scan with IPAM's blocks. source is where the scan came from, "azure" or "on-prem",
// which is also what IPAM calls that location. It returns how many ranges match, and every difference
// in address order.
func Compare(blocks []ipam.Block, found []discovery.Network, source string) (int, []Difference) {
	var ipamBlocks []held
	for _, b := range blocks {
		if prefix, err := netip.ParsePrefix(b.CIDR); err == nil {
			ipamBlocks = append(ipamBlocks, held{prefix, b})
		}
	}

	// The same range found twice in one place, such as a VNet with one subnet that fills it, is one network.
	groups := map[netip.Prefix][]discovery.Network{}
	for _, n := range found {
		groups[n.CIDR] = append(groups[n.CIDR], n)
	}

	matches := 0
	diffs := []Difference{}
	for prefix, group := range groups {
		if d := check(prefix, group, found, ipamBlocks, source); d != nil {
			diffs = append(diffs, *d)
		} else {
			matches++
		}
	}

	// Blocks IPAM has as in use at this source, that nothing found overlaps. An empty scan proves nothing.
	if len(found) > 0 {
		for _, h := range ipamBlocks {
			inUse := slices.ContainsFunc(found, func(n discovery.Network) bool { return n.CIDR.Overlaps(h.prefix) })
			if h.block.State == "used" && is(h.block.Location, source) && !inUse {
				b := h.block
				reason := fmt.Sprintf("The %s scan found nothing in this range.", label(source))
				diffs = append(diffs, Difference{Kind: "not-found", CIDR: b.CIDR, Block: &b, Reason: reason, prefix: h.prefix})
			}
		}
	}

	slices.SortFunc(diffs, func(a, b Difference) int {
		return cmp.Or(a.prefix.Addr().Compare(b.prefix.Addr()), cmp.Compare(a.prefix.Bits(), b.prefix.Bits()))
	})
	return matches, diffs
}

// check compares one range found in production with IPAM. It returns nil when they agree.
func check(prefix netip.Prefix, group, found []discovery.Network, ipamBlocks []held, source string) *Difference {
	d := &Difference{CIDR: prefix.String(), Found: group, prefix: prefix}
	n := group[0]
	for _, g := range group {
		if g.Kind == "vnet" { // a VNet names the range better than a subnet that fills it
			n = g
		}
	}

	// The same range, or one that overlaps it, somewhere else in production
	for _, other := range found {
		if other.Place != n.Place && other.CIDR.Overlaps(prefix) {
			d.Kind, d.Reason = "conflict", fmt.Sprintf("Overlaps %s elsewhere: %s.", other.CIDR, other.Description)
			return d
		}
	}

	// IPAM has this exact range
	if i := slices.IndexFunc(ipamBlocks, func(h held) bool { return h.prefix == prefix }); i >= 0 {
		b := ipamBlocks[i].block
		d.Block = &b
		if b.Location != nil && *b.Location != source {
			d.Kind, d.Reason = "conflict", fmt.Sprintf("IPAM has this range as %s, but it is also in %s.", label(*b.Location), label(source))
			return d
		}
		var reasons []string
		if b.Location == nil {
			reasons = append(reasons, "IPAM does not say where it is")
		}
		if b.State == "reserved" {
			reasons = append(reasons, "IPAM has it as reserved, but it is in use")
		}
		if len(reasons) == 0 {
			return nil
		}
		changed := b
		changed.Location, changed.State = &source, "used"
		d.Kind, d.Reason = "differs", strings.Join(reasons, "; ")+"."
		d.Change = &ipam.Change{Action: "change-block", CIDR: b.CIDR, Block: &changed}
		return d
	}

	// The space around it, and any blocks inside it, must be at this source too
	if a := nearest(ipamBlocks, prefix, func(h held) bool { return h.block.Location != nil }); a != nil && *a.block.Location != source {
		d.Kind, d.Reason = "conflict", fmt.Sprintf("It sits inside %s %s, which IPAM has as %s.", a.block.CIDR, a.block.Name, label(*a.block.Location))
		return d
	}
	for _, h := range ipamBlocks {
		if h.prefix.Bits() > prefix.Bits() && prefix.Contains(h.prefix.Addr()) && h.block.Location != nil && *h.block.Location != source {
			d.Kind, d.Reason = "conflict", fmt.Sprintf("It holds %s %s, which IPAM has as %s.", h.block.CIDR, h.block.Name, label(*h.block.Location))
			return d
		}
	}

	// Not in IPAM: add it as used, with the site and owner of the block it goes in, as carving does
	block := ipam.Block{CIDR: prefix.String(), Name: n.Name, State: "used", Location: &source, Visibility: "private", Usage: "internal", Description: n.Description}
	if p := nearest(ipamBlocks, prefix, func(held) bool { return true }); p != nil {
		block.Site, block.Owner, block.Visibility, block.Usage = p.block.Site, p.block.Owner, p.block.Visibility, p.block.Usage
	}
	d.Kind, d.Reason = "missing", "Not in IPAM."
	d.Change = &ipam.Change{Action: "add-block", Block: &block}
	return d
}

// nearest finds the smallest IPAM block that holds the range and passes the test, if any.
func nearest(ipamBlocks []held, prefix netip.Prefix, test func(held) bool) *held {
	var best *held
	for i, h := range ipamBlocks {
		holds := h.prefix.Bits() < prefix.Bits() && h.prefix.Contains(prefix.Addr())
		if holds && test(h) && (best == nil || h.prefix.Bits() > best.prefix.Bits()) {
			best = &ipamBlocks[i]
		}
	}
	return best
}

func is(location *string, value string) bool { return location != nil && *location == value }

// label is how a location reads in a sentence.
func label(location string) string {
	if location == "azure" {
		return "Azure"
	}
	return location
}
