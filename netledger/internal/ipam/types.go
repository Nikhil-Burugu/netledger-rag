// Package ipam is NetLedger's IP address management: blocks, sites and commits.
// This file describes the data it stores and the changes a commit can carry.
package ipam

import (
	"encoding/json"
	"time"
)

// Block is one CIDR block: a root block such as 172.16.0.0/12, or a block carved inside another.
type Block struct {
	CIDR        string  `json:"cidr"`
	Parent      *string `json:"parent"` // the block it sits inside; empty for a root block
	Name        string  `json:"name"`
	State       string  `json:"state"`      // "used" or "reserved"
	Site        *string `json:"site"`       // site name, if it has one
	Location    *string `json:"location"`   // "azure" or "on-prem", if set
	Visibility  string  `json:"visibility"` // "private" or "public"
	Usage       string  `json:"usage"`      // "internal" or "external"
	Owner       string  `json:"owner"`      // owner team
	VLAN        *int    `json:"vlan"`
	VLANType    *string `json:"vlanType"` // what the VLAN carries, such as Data or Voice, if set
	Gateway     *string `json:"gateway"`
	Description string  `json:"description"`
}

// Site is a place blocks belong to: an office, a data center or an Azure region.
type Site struct {
	Name   string `json:"name"`
	Code   string `json:"code"`
	Kind   string `json:"kind"`
	Notes  string `json:"notes"`
	Blocks int    `json:"blocks"` // how many blocks belong to it (read only)
}

// Change is one step inside a commit.
type Change struct {
	Action   string `json:"action"`             // add-block, change-block, remove-block, add-site or add-vlan-type
	CIDR     string `json:"cidr,omitempty"`     // the block to change or remove
	Block    *Block `json:"block,omitempty"`    // the new values, for add-block and change-block
	Site     *Site  `json:"site,omitempty"`     // the new site, for add-site
	VLANType string `json:"vlanType,omitempty"` // the new VLAN type, for add-vlan-type
}

// CommitRequest is what the screens, or a script, send to save a set of changes.
type CommitRequest struct {
	Message string   `json:"message"`
	Changes []Change `json:"changes"`
}

// Commit is a saved commit, as shown in the commit log.
type Commit struct {
	ID        int64          `json:"id"`
	Message   string         `json:"message"`
	Author    string         `json:"author"`
	CreatedAt time.Time      `json:"createdAt"`
	Changes   []ChangeRecord `json:"changes"`
}

// ChangeRecord is one saved change: what it was about, and the values before and after.
type ChangeRecord struct {
	Action  string          `json:"action"`
	Subject string          `json:"subject"`
	Before  json.RawMessage `json:"before"`
	After   json.RawMessage `json:"after"`
}

// CommitError says, in plain English, why a commit could not be saved.
// Index is the change it is about, or -1 when it is about the whole commit.
type CommitError struct {
	Index  int
	Reason string
}

func (e *CommitError) Error() string { return e.Reason }
