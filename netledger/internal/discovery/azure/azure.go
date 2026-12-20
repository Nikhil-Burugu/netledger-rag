// Package azure reads Azure with a Resource Graph query: the address space of every VNet and subnet,
// for Reconcile (Scan).
// It signs in with your az login and only reads: it never changes anything in Azure.
package azure

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"strings"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
	"github.com/Azure/azure-sdk-for-go/sdk/azidentity"
	"github.com/Azure/azure-sdk-for-go/sdk/resourcemanager/resourcegraph/armresourcegraph"

	"netledger/internal/discovery"
)

// Every VNet you can see, with its subscription's name, its address space and its subnets.
const query = `resources
| where type =~ 'microsoft.network/virtualnetworks'
| join kind=leftouter (resourcecontainers
    | where type =~ 'microsoft.resources/subscriptions'
    | project subscriptionId, subscriptionName = name) on subscriptionId
| project id, name, resourceGroup, location,
    subscription = iff(isempty(subscriptionName), subscriptionId, subscriptionName),
    prefixes = properties.addressSpace.addressPrefixes, subnets = properties.subnets`

// vnet is one row of the query's answer.
type vnet struct {
	ID            string   `json:"id"`
	Name          string   `json:"name"`
	ResourceGroup string   `json:"resourceGroup"`
	Location      string   `json:"location"`
	Subscription  string   `json:"subscription"`
	Prefixes      []string `json:"prefixes"`
	Subnets       []struct {
		Name       string `json:"name"`
		Properties struct {
			AddressPrefix   string   `json:"addressPrefix"`
			AddressPrefixes []string `json:"addressPrefixes"` // set instead of AddressPrefix when a subnet has several
		} `json:"properties"`
	} `json:"subnets"`
}

// Scan returns every VNet's address ranges and every subnet, in all the subscriptions your az login can see.
func Scan(ctx context.Context) ([]discovery.Network, error) {
	rows, err := queryAll(ctx, query)
	if err != nil {
		return nil, err
	}
	networks := []discovery.Network{}
	for _, row := range rows {
		var v vnet
		if err := json.Unmarshal(row, &v); err != nil {
			return nil, plainError(err)
		}
		networks = append(networks, rangesOf(v)...)
	}
	return networks, nil
}

// queryAll runs one Resource Graph query with your az login and returns every row of the answer, one JSON
// object each. Big answers come in pages of 1,000 rows; it reads them all. It only reads.
func queryAll(ctx context.Context, kql string) ([]json.RawMessage, error) {
	credential, err := azidentity.NewAzureCLICredential(nil)
	if err != nil {
		return nil, plainError(err)
	}
	client, err := armresourcegraph.NewClient(credential, nil)
	if err != nil {
		return nil, plainError(err)
	}
	request := armresourcegraph.QueryRequest{
		Query:   to.Ptr(kql),
		Options: &armresourcegraph.QueryRequestOptions{ResultFormat: to.Ptr(armresourcegraph.ResultFormatObjectArray), Top: to.Ptr[int32](1000)},
	}
	var rows []json.RawMessage
	for {
		page, err := client.Resources(ctx, request, nil)
		if err != nil {
			return nil, plainError(err)
		}
		// The answer comes as plain JSON values; turning them back into JSON gives one object per row.
		raw, err := json.Marshal(page.Data)
		if err != nil {
			return nil, plainError(err)
		}
		var pageRows []json.RawMessage
		if err := json.Unmarshal(raw, &pageRows); err != nil {
			return nil, plainError(err)
		}
		rows = append(rows, pageRows...)
		if page.SkipToken == nil || *page.SkipToken == "" {
			return rows, nil
		}
		request.Options.SkipToken = page.SkipToken
	}
}

// rangesOf lists one VNet's address ranges, then each of its subnets.
func rangesOf(v vnet) []discovery.Network {
	where := fmt.Sprintf("subscription %s, resource group %s, %s", v.Subscription, v.ResourceGroup, v.Location) // for example "subscription Prod, resource group rg-net, eastus2"
	var found []discovery.Network
	add := func(text, kind, name, description string) {
		if prefix, err := netip.ParsePrefix(text); err == nil {
			found = append(found, discovery.Network{CIDR: prefix.Masked(), Kind: kind, Name: name, Place: v.ID, Description: description})
		}
	}
	for _, prefix := range v.Prefixes {
		add(prefix, "vnet", v.Name, fmt.Sprintf("Azure VNet %s in %s", v.Name, where))
	}
	for _, s := range v.Subnets {
		prefixes := s.Properties.AddressPrefixes
		if s.Properties.AddressPrefix != "" {
			prefixes = append(prefixes, s.Properties.AddressPrefix)
		}
		for _, prefix := range prefixes {
			add(prefix, "subnet", s.Name, fmt.Sprintf("Azure subnet %s in VNet %s, %s", s.Name, v.Name, where))
		}
	}
	return found
}

// plainError turns the usual sign-in and permission problems into a next step people can take.
// Anything else goes to the server log in full, and the screen only says where to look.
func plainError(err error) error {
	var refused *azcore.ResponseError
	switch {
	case strings.Contains(err.Error(), "az login"):
		return errors.New("Azure did not let NetLedger in. Run az login in PowerShell, then scan again.")
	case strings.Contains(err.Error(), "Azure CLI not found"):
		return errors.New("The Azure CLI is not installed. Install it, run az login, then scan again.")
	case errors.As(err, &refused):
		return fmt.Errorf("Azure refused the query (%s). Check that your account can read the subscriptions.", refused.ErrorCode)
	default:
		slog.Error("Azure scan failed", "error", err)
		return errors.New("Could not read Azure. The details are in the server log.")
	}
}
