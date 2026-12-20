// Turns the block tree into what the Blocks screen shows:
// - treeRows: one row per visible block; an open block lists the blocks inside it (free space is not listed)
// - segmentsOf: the pieces that fill one block, free space included, in address order (used by the address strip)
import { childrenOf, getTree, type ViewBlock } from "./blocksStore";
import { countLabel, fraction, freeRanges, parseCidr, toCidr } from "./cidr";

export type Segment = {
  cidr: string;
  name: string;
  state: "used" | "reserved" | "free";
  pending: ViewBlock["pending"];
  size: bigint; // number of addresses
  share: number; // 0 to 1: its part of the parent
  block?: ViewBlock; // missing for free space
};

export type TreeRow = {
  cidr: string;
  name: string;
  state: "used" | "reserved";
  pending: ViewBlock["pending"];
  site: string | null;
  depth: number;
  canOpen: boolean; // it has blocks inside it to show
  isOpen: boolean;
  sizeLabel: string;
  carved: number; // 0 to 1: how much of the block is split into smaller blocks
};

const byStart = (a: Segment, b: Segment) => {
  const x = parseCidr(a.cidr).start;
  const y = parseCidr(b.cidr).start;
  return x < y ? -1 : x > y ? 1 : 0;
};

export function segmentsOf(cidr: string): Segment[] {
  const parent = parseCidr(cidr);
  const children = childrenOf(cidr);
  const ranges = children.map((c) => parseCidr(c.cidr));
  const pieces: Segment[] = [
    ...children.map((c, i) => ({
      cidr: c.cidr, name: c.name, state: c.state, pending: c.pending,
      size: ranges[i].size, share: fraction(ranges[i].size, parent.size), block: c,
    })),
    ...freeRanges(parent, ranges).map((g) => ({
      cidr: toCidr(g), name: "Free space", state: "free" as const, pending: null,
      size: g.size, share: fraction(g.size, parent.size),
    })),
  ];
  return pieces.sort(byStart);
}

export function treeRows(expanded: string[]): TreeRow[] {
  const rows: TreeRow[] = [];

  function visit(block: ViewBlock, depth: number) {
    const range = parseCidr(block.cidr);
    const children = childrenOf(block.cidr);
    const carvedSize = children.reduce((sum, c) => sum + parseCidr(c.cidr).size, 0n);
    const isOpen = children.length > 0 && expanded.includes(block.cidr);
    rows.push({
      cidr: block.cidr, name: block.name, state: block.state, pending: block.pending, site: block.site,
      depth, canOpen: children.length > 0, isOpen, sizeLabel: countLabel(range.size), carved: fraction(carvedSize, range.size),
    });
    if (isOpen) children.forEach((child) => visit(child, depth + 1));
  }

  getTree().roots.forEach((root) => visit(root, 0));
  return rows;
}
