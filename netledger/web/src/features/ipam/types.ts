// The shapes of IPAM data, matching what the NetLedger server sends and accepts.

export type BlockFields = {
  cidr: string;
  name: string;
  state: "used" | "reserved";
  site: string | null;
  location: "azure" | "on-prem" | null;
  visibility: "private" | "public";
  usage: "internal" | "external";
  owner: string; // owner team
  vlan: number | null;
  vlanType: string | null; // what the VLAN carries, such as Data, Voice or Printer
  gateway: string | null;
  description: string;
};

// A block as the server stores it: its values plus the block it sits inside.
export type Block = BlockFields & { parent: string | null };

export type Site = { name: string; code: string; kind: string; notes: string; blocks: number };

// One pending change. Nothing reaches the server until it is committed.
export type Change =
  | { action: "add-block"; block: BlockFields }
  | { action: "change-block"; cidr: string; block: BlockFields }
  | { action: "remove-block"; cidr: string }
  | { action: "add-vlan-type"; vlanType: string };

// One saved change in the commit log, with the values before and after.
export type ChangeRecord = {
  action: string;
  subject: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export type Commit = { id: number; message: string; author: string; createdAt: string; changes: ChangeRecord[] };
