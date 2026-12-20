// Reading CIDRs and IP addresses, for IPv4 and IPv6, with errors written for people.
package ipam

import (
	"fmt"
	"net/netip"
	"strings"
)

// ParseBlockCIDR reads a block's CIDR. It has to start on its own boundary:
// 172.20.64.0/20 is fine, but 172.20.65.0/20 is not, and the error suggests the fix.
func ParseBlockCIDR(text string) (netip.Prefix, error) {
	text = strings.TrimSpace(text)
	prefix, err := netip.ParsePrefix(text)
	if err != nil {
		return netip.Prefix{}, fmt.Errorf("%q is not a CIDR. Write it like 172.20.0.0/16 or 2001:db8::/32.", text)
	}
	if prefix.Addr().Is4In6() || prefix.Addr().Zone() != "" {
		return netip.Prefix{}, fmt.Errorf("%q is not a plain IPv4 or IPv6 CIDR.", text)
	}
	if prefix != prefix.Masked() {
		return netip.Prefix{}, fmt.Errorf("%s does not start on a /%d boundary. Did you mean %s?", prefix, prefix.Bits(), prefix.Masked())
	}
	return prefix, nil
}

// ParseGateway reads an optional gateway address and checks it sits inside the block.
// An empty value means "no gateway".
func ParseGateway(text *string, block netip.Prefix) (*string, error) {
	if text == nil || strings.TrimSpace(*text) == "" {
		return nil, nil
	}
	addr, err := netip.ParseAddr(strings.TrimSpace(*text))
	if err != nil {
		return nil, fmt.Errorf("%q is not an IP address.", *text)
	}
	if !block.Contains(addr) {
		return nil, fmt.Errorf("The gateway %s is not inside %s.", addr, block)
	}
	gateway := addr.String()
	return &gateway, nil
}
