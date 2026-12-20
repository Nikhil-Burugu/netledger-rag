// The IP blocks on screen. Committed blocks come from the NetLedger server; the changes you make
// stay here in the browser, as pending changes, until you commit them.
// Screens read everything with useBlocks() and change it with the functions below.
import { useSyncExternalStore } from "react";
import { getJSON, postJSON } from "../../api/client";
import { contains, countFree, freeBlocks, parseCidr, toCidr, type Range } from "./cidr";
import type { Block, BlockFields, Change, Commit, Site } from "./types";

// A block as it will look once your pending changes are committed.
export type ViewBlock = BlockFields & { pending: "add" | "change" | "remove" | null };

type State = {
  status: "loading" | "ready" | "error";
  error: string | null;
  blocks: Block[]; // committed, from the server
  sites: Site[];
  siteKinds: string[];
  vlanTypes: string[]; // saved on the server; see allVLANTypes() for the ones you added too
  pending: Change[];
  expanded: string[]; // blocks that are open in the tree
  selected: string | null;
  justAdded: string[]; // blocks added a moment ago, so they can decode into place
};

let state: State = {
  status: "loading", error: null, blocks: [], sites: [], siteKinds: [], vlanTypes: [],
  pending: [], expanded: [], selected: null, justAdded: [],
};

const listeners = new Set<() => void>();

function update(changes: Partial<State>) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBlocks() {
  return useSyncExternalStore(subscribe, () => state);
}

// ---------- Loading and saving ----------

export async function loadBlocks() {
  try {
    const [b, s, v] = await Promise.all([
      getJSON<{ blocks: Block[] }>("/api/blocks"),
      getJSON<{ sites: Site[]; kinds: string[] }>("/api/sites"),
      getJSON<{ vlanTypes: string[] }>("/api/vlan-types"),
    ]);
    // The first time, open the root blocks and select the first one.
    const firstLoad = state.status === "loading" && b.blocks.length > 0;
    update({
      status: "ready", error: null, blocks: b.blocks, sites: s.sites, siteKinds: s.kinds, vlanTypes: v.vlanTypes,
      ...(firstLoad ? { expanded: b.blocks.filter((x) => !x.parent).map((x) => x.cidr), selected: b.blocks[0].cidr } : {}),
    });
  } catch (e) {
    update({ status: "error", error: e instanceof Error ? e.message : String(e) });
  }
}

// Sends your pending changes to the server as one commit. If the server refuses, the error is
// thrown and your pending changes stay as they are.
export async function commitPending(message: string): Promise<Commit> {
  const { commit } = await postJSON<{ commit: Commit }>("/api/commits", { message, changes: state.pending });
  update({ pending: [], justAdded: [] });
  await loadBlocks();
  return commit;
}

export function discardPending() {
  const stillThere = state.blocks.some((b) => b.cidr === state.selected);
  update({ pending: [], justAdded: [], selected: stillThere ? state.selected : null });
}

// ---------- Reading the tree ----------

export type Tree = {
  roots: ViewBlock[];
  children: Map<string, ViewBlock[]>;
  parentOf: Map<string, string | null>;
  byCidr: Map<string, ViewBlock>;
};

let cache: { blocks: Block[]; pending: Change[]; tree: Tree } | null = null;

// The tree of committed blocks with your pending changes applied. Built again only when they change.
export function getTree(): Tree {
  if (!cache || cache.blocks !== state.blocks || cache.pending !== state.pending) {
    cache = { blocks: state.blocks, pending: state.pending, tree: buildTree(viewBlocks()) };
  }
  return cache.tree;
}

function viewBlocks(): ViewBlock[] {
  const removed = state.pending.flatMap((c) => (c.action === "remove-block" ? [parseCidr(c.cidr)] : []));
  const edited = new Map(state.pending.flatMap((c) => (c.action === "change-block" ? [[c.cidr, c.block] as const] : [])));
  const list: ViewBlock[] = state.blocks.map((b) => {
    // Removing a block takes the blocks inside it too
    const range = parseCidr(b.cidr);
    if (removed.some((r) => contains(r, range))) return { ...b, pending: "remove" as const };
    const edit = edited.get(b.cidr);
    return edit ? { ...edit, cidr: b.cidr, pending: "change" as const } : { ...b, pending: null };
  });
  for (const c of state.pending) if (c.action === "add-block") list.push({ ...c.block, pending: "add" });
  return list;
}

// Each block's parent is the smallest other block that holds it.
function buildTree(blocks: ViewBlock[]): Tree {
  const order = (a: Range, b: Range) =>
    a.v6 !== b.v6 ? (a.v6 ? 1 : -1) : a.start !== b.start ? (a.start < b.start ? -1 : 1) : a.size === b.size ? 0 : a.size > b.size ? -1 : 1;
  const items = blocks.map((block) => ({ block, range: parseCidr(block.cidr) })).sort((x, y) => order(x.range, y.range));

  const tree: Tree = { roots: [], children: new Map(), parentOf: new Map(), byCidr: new Map() };
  const open: typeof items = []; // the chain of blocks that hold the current one
  for (const item of items) {
    while (open.length > 0 && !contains(open[open.length - 1].range, item.range)) open.pop();
    const parent = open[open.length - 1];
    tree.parentOf.set(item.block.cidr, parent ? parent.block.cidr : null);
    if (parent) tree.children.get(parent.block.cidr)!.push(item.block);
    else tree.roots.push(item.block);
    tree.children.set(item.block.cidr, []);
    tree.byCidr.set(item.block.cidr, item.block);
    open.push(item);
  }
  return tree;
}

export function findBlock(cidr: string): ViewBlock | undefined {
  return getTree().byCidr.get(cidr);
}

export function childrenOf(cidr: string): ViewBlock[] {
  return getTree().children.get(cidr) ?? [];
}

// The chain of blocks from a root down to the given block, for example /12, then /16, then /18.
export function pathTo(cidr: string): ViewBlock[] {
  const tree = getTree();
  const path: ViewBlock[] = [];
  for (let at: string | null | undefined = cidr; at; at = tree.parentOf.get(at)) {
    const block = tree.byCidr.get(at);
    if (block) path.unshift(block);
  }
  return path;
}

// The pending removal that takes a block away: the block's own, or that of a bigger block it sits inside.
export function removedWith(cidr: string): string | undefined {
  const range = parseCidr(cidr);
  return state.pending.flatMap((c) => (c.action === "remove-block" ? [c.cidr] : [])).find((r) => contains(parseCidr(r), range));
}

// How many saved blocks sit inside a block. Removing the block removes them too.
export function countInside(cidr: string): number {
  const range = parseCidr(cidr);
  return state.blocks.filter((b) => b.cidr !== cidr && contains(range, parseCidr(b.cidr))).length;
}

// VLAN types you can pick: the saved ones, plus any your pending changes add.
export function allVLANTypes(): string[] {
  const added = state.pending.flatMap((c) => (c.action === "add-vlan-type" ? [c.vlanType] : []));
  return [...state.vlanTypes, ...added].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

// ---------- Changing the tree (all of these are pending until you commit) ----------

export function toggleBlock(cidr: string) {
  const isOpen = state.expanded.includes(cidr);
  update({ expanded: isOpen ? state.expanded.filter((c) => c !== cidr) : [...state.expanded, cidr] });
}

export function selectBlock(cidr: string) {
  update({ selected: cidr });
}

// Selects a block and opens every block above it, so it shows in the tree.
export function revealBlock(cidr: string) {
  const above = pathTo(cidr).slice(0, -1).map((b) => b.cidr);
  update({ selected: cidr, expanded: [...new Set([...state.expanded, ...above])] });
}

// The free blocks of one size inside a parent, lowest addresses first, for the Carve dialog to
// list, and how many there are in all.
// ponytail: lists at most 4,096 so the dialog stays quick; add a "jump to address" box if people need the rest.
export function freeToCarve(parentCidr: string, prefix: number) {
  const parent = parseCidr(parentCidr);
  const used = childrenOf(parentCidr).map((b) => parseCidr(b.cidr));
  return { cidrs: freeBlocks(parent, used, prefix, 4096).map(toCidr), total: countFree(parent, used, prefix) };
}

// New blocks carved inside a parent take the parent's site, location and owner.
export function carve(parentCidr: string, cidrs: string[], name: string) {
  const parent = findBlock(parentCidr);
  if (!parent || cidrs.length === 0) return;
  const added: Change[] = cidrs.map((cidr, i) => ({
    action: "add-block",
    block: { ...newBlock(parent), cidr, name: cidrs.length > 1 ? `${name} ${i + 1}` : name },
  }));
  update({
    pending: [...state.pending, ...added],
    justAdded: cidrs,
    expanded: state.expanded.includes(parentCidr) ? state.expanded : [...state.expanded, parentCidr],
  });
}

// Empty values for a new block, optionally taking site, location and owner from a parent.
export function newBlock(parent?: ViewBlock): BlockFields {
  return {
    cidr: "", name: "", state: "used", site: parent?.site ?? null, location: parent?.location ?? null,
    visibility: parent?.visibility ?? "private", usage: parent?.usage ?? "internal", owner: parent?.owner ?? "",
    vlan: null, vlanType: null, gateway: null, description: "",
  };
}

// Adds a block typed in by hand, anywhere. Returns a problem to show, or null when it worked.
export function addBlock(fields: BlockFields): string | null {
  let cidr: string;
  try {
    cidr = toCidr(parseCidr(fields.cidr));
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  if (findBlock(cidr)) return `${cidr} already exists.`;
  const vlanType = pickVLANType(fields.vlanType);
  update({ pending: [...state.pending, { action: "add-block", block: { ...fields, cidr, vlanType } }], justAdded: [cidr] });
  revealBlock(cidr);
  return null;
}

export function editBlock(cidr: string, fields: BlockFields) {
  const block = { ...fields, cidr, vlanType: pickVLANType(fields.vlanType) };
  const isNew = state.pending.some((c) => c.action === "add-block" && c.block.cidr === cidr);
  const pending = isNew
    ? state.pending.map((c) => (c.action === "add-block" && c.block.cidr === cidr ? { ...c, block } : c))
    : [...state.pending.filter((c) => !(c.action === "change-block" && c.cidr === cidr)), { action: "change-block" as const, cidr, block }];
  update({ pending });
}

// Marks a block for removal, with every block inside it. A block you only just added is simply dropped.
// Pending changes to the block and the blocks inside it are dropped too, since they all go.
export function removeBlock(cidr: string) {
  const isNew = state.pending.some((c) => c.action === "add-block" && c.block.cidr === cidr);
  if (isNew) {
    const parent = getTree().parentOf.get(cidr) ?? null;
    update({ pending: state.pending.filter((c) => !(c.action === "add-block" && c.block.cidr === cidr)), selected: parent });
    return;
  }
  const range = parseCidr(cidr);
  const goesToo = (c: Change) => {
    const about = c.action === "add-block" ? c.block.cidr : c.action === "change-block" || c.action === "remove-block" ? c.cidr : null;
    return about !== null && contains(range, parseCidr(about));
  };
  update({ pending: [...state.pending.filter((c) => !goesToo(c)), { action: "remove-block", cidr }] });
}

// Marks several blocks for removal at once. A block inside another one on the list goes with it anyway.
export function removeBlocks(cidrs: string[]) {
  for (const cidr of outermost(cidrs)) if (!removedWith(cidr)) removeBlock(cidr);
}

// How many blocks removing these takes away: each one and the saved blocks inside it, counted once.
// (Dropping a block you only just added takes nothing else with it.)
export function countRemoval(cidrs: string[]): number {
  return outermost(cidrs).reduce((sum, cidr) => sum + 1 + (findBlock(cidr)?.pending === "add" ? 0 : countInside(cidr)), 0);
}

// The blocks on a list that are not inside another block on the list.
function outermost(cidrs: string[]): string[] {
  const ranges = cidrs.map(parseCidr);
  return cidrs.filter((_, i) => !ranges.some((outer, j) => j !== i && contains(outer, ranges[i])));
}

// Takes back a pending removal: the block's own, or the removal of a bigger block it sits inside.
export function keepBlock(cidr: string) {
  const range = parseCidr(cidr);
  update({ pending: state.pending.filter((c) => !(c.action === "remove-block" && contains(parseCidr(c.cidr), range))) });
}

// The VLAN type a block uses, spelled as saved ("voice" becomes "Voice"). A type that is not in the
// list yet is added to your pending changes, at the front, so the server creates it before any block uses it.
function pickVLANType(name: string | null): string | null {
  const wanted = name?.trim();
  if (!wanted) return null;
  const known = allVLANTypes().find((t) => t.toLowerCase() === wanted.toLowerCase());
  if (known) return known;
  update({ pending: [{ action: "add-vlan-type", vlanType: wanted }, ...state.pending] });
  return wanted;
}
