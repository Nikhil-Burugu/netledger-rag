// Tests for reading CIDRs and gateways. Run them with: go test ./...
package ipam

import (
	"net/netip"
	"strings"
	"testing"
)

func TestParseBlockCIDR(t *testing.T) {
	good := []string{"172.20.0.0/16", "10.0.0.0/8", " 192.168.10.0/24 ", "2001:db8::/32", "0.0.0.0/0"}
	for _, text := range good {
		if _, err := ParseBlockCIDR(text); err != nil {
			t.Errorf("%q should be accepted, got: %v", text, err)
		}
	}

	bad := map[string]string{
		"172.20.65.0/20":      "Did you mean 172.20.64.0/20?",
		"172.20.0.0":          "is not a CIDR",
		"172.20.0.0/33":       "is not a CIDR",
		"hello":               "is not a CIDR",
		"2001:db8::1/32":      "Did you mean 2001:db8::/32?",
		"::ffff:10.0.0.0/104": "not a plain IPv4 or IPv6 CIDR",
	}
	for text, want := range bad {
		_, err := ParseBlockCIDR(text)
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%q: want an error containing %q, got: %v", text, want, err)
		}
	}
}

func TestParseGateway(t *testing.T) {
	block := netip.MustParsePrefix("172.20.4.0/24")
	inside, outside, empty := "172.20.4.1", "10.0.0.1", "  "

	if got, err := ParseGateway(&inside, block); err != nil || got == nil || *got != "172.20.4.1" {
		t.Errorf("a gateway inside the block should be accepted, got %v, %v", got, err)
	}
	if _, err := ParseGateway(&outside, block); err == nil {
		t.Error("a gateway outside the block should be refused")
	}
	if got, err := ParseGateway(&empty, block); err != nil || got != nil {
		t.Errorf("an empty gateway should mean no gateway, got %v, %v", got, err)
	}
}
