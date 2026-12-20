-- What NetLedger found the last time it looked at production: Azure now, the on-prem network later.
-- This is discovered data, not a commit: a new scan of a source replaces the one before it.
CREATE TABLE scans (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source     text NOT NULL CHECK (source IN ('azure', 'on-prem')),
    scanned_at timestamptz NOT NULL DEFAULT now()
);

-- One row per address range a scan found, for example a VNet's address space or one of its subnets.
CREATE TABLE scan_networks (
    scan_id     bigint NOT NULL REFERENCES scans (id) ON DELETE CASCADE,
    cidr        cidr NOT NULL,
    kind        text NOT NULL,              -- vnet or subnet
    name        text NOT NULL,
    place       text NOT NULL,              -- where it lives, such as its VNet; same place means same network
    description text NOT NULL DEFAULT ''    -- where to find it, in plain English
);
CREATE INDEX scan_networks_scan ON scan_networks (scan_id);
