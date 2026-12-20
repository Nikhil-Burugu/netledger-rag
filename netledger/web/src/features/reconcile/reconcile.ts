// Talks to the server's Reconcile API: scan a source, read how it differs from IPAM, and save the fixes.
import { getJSON, postJSON } from "../../api/client";
import type { Block, Change, Commit } from "../ipam/types";

export type Source = "azure" | "on-prem";

// One address range found in production, such as a VNet's address space or a subnet.
export type Network = { cidr: string; kind: string; name: string; place: string; description: string };

export type Difference = {
  kind: "missing" | "differs" | "not-found" | "conflict";
  cidr: string;
  found: Network[] | null; // what production has at this address
  block: Block | null; // what IPAM has at this address
  reason: string;
  change: Change | null; // what Reconcile would commit; null when a person has to decide
};

// The last scan of a source, compared with IPAM.
export type Comparison = { scannedAt: string | null; found: number; matches: number; differences: Difference[] };

export const readComparison = (source: Source) => getJSON<Comparison>(`/api/reconcile/${source}`);
export const scanNow = (source: Source) => postJSON<Comparison>(`/api/scans/${source}`, {});
export const commitChanges = (message: string, changes: Change[]) => postJSON<{ commit: Commit }>("/api/commits", { message, changes });
