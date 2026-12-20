// IP maths for IPv4 and IPv6: read and write addresses and CIDRs, find the free space inside a
// block, and list the free blocks of a given size. Numbers are BigInt so IPv6 fits.
// The server checks everything again when you commit; this file is for showing and previewing.

export type Range = { start: bigint; size: bigint; v6: boolean };

const bitsOf = (v6: boolean) => (v6 ? 128 : 32);

export function parseAddress(text: string): { value: bigint; v6: boolean } {
  const ip = text.trim();
  return ip.includes(":") ? { value: parseV6(ip), v6: true } : { value: parseV4(ip), v6: false };
}

function parseV4(ip: string): bigint {
  const parts = ip.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) {
    throw new Error(`"${ip}" is not an IP address.`);
  }
  return parts.reduce((n, p) => n * 256n + BigInt(p), 0n);
}

function parseV6(ip: string): bigint {
  const halves = ip.split("::");
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  const groups = [...head, ...Array<string>(halves.length === 2 ? Math.max(missing, 0) : 0).fill("0"), ...tail];
  const wellFormed = halves.length <= 2 && (halves.length === 2 ? missing >= 1 : missing === 0);
  if (!wellFormed || groups.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) {
    throw new Error(`"${ip}" is not an IP address.`);
  }
  return groups.reduce((n, g) => (n << 16n) + BigInt(parseInt(g, 16)), 0n);
}

export function formatAddress(value: bigint, v6: boolean): string {
  if (!v6) return [24n, 16n, 8n, 0n].map((shift) => ((value >> shift) & 255n).toString()).join(".");
  const groups = Array.from({ length: 8 }, (_, i) => Number((value >> BigInt((7 - i) * 16)) & 0xffffn));
  // The longest run of two or more zero groups is written as "::"
  let best = { start: -1, length: 1 };
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0) j++;
    if (j - i > best.length) best = { start: i, length: j - i };
    i = j;
  }
  const hex = groups.map((g) => g.toString(16));
  if (best.start < 0) return hex.join(":");
  return `${hex.slice(0, best.start).join(":")}::${hex.slice(best.start + best.length).join(":")}`;
}

// "172.20.0.0/16" becomes { start, size }. The address must sit on its block boundary.
export function parseCidr(cidr: string): Range {
  const [ip, prefixText, extra] = cidr.trim().split("/");
  const { value, v6 } = parseAddress(ip);
  const prefix = Number(prefixText);
  if (extra !== undefined || prefixText === undefined || !/^\d+$/.test(prefixText) || prefix > bitsOf(v6)) {
    throw new Error(`"${cidr.trim()}" is not a CIDR. Write it like 172.20.0.0/16 or 2001:db8::/32.`);
  }
  const size = 1n << BigInt(bitsOf(v6) - prefix);
  if (value % size !== 0n) {
    const fixed = `${formatAddress(value - (value % size), v6)}/${prefix}`;
    throw new Error(`${cidr.trim()} does not start on a /${prefix} boundary. Did you mean ${fixed}?`);
  }
  return { start: value, size, v6 };
}

export function prefixLength(range: Range): number {
  return bitsOf(range.v6) - (range.size.toString(2).length - 1);
}

export function toCidr(range: Range): string {
  return `${formatAddress(range.start, range.v6)}/${prefixLength(range)}`;
}

export function firstAddress(range: Range): string {
  return formatAddress(range.start, range.v6);
}

export function lastAddress(range: Range): string {
  return formatAddress(range.start + range.size - 1n, range.v6);
}

export function contains(outer: Range, inner: Range): boolean {
  return outer.v6 === inner.v6 && inner.start >= outer.start && inner.start + inner.size <= outer.start + outer.size;
}

export function overlaps(a: Range, b: Range): boolean {
  return a.v6 === b.v6 && a.start < b.start + b.size && b.start < a.start + a.size;
}

// The free space inside a parent, written as the fewest whole CIDR blocks.
export function freeRanges(parent: Range, used: Range[]): Range[] {
  const sorted = [...used].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const end = parent.start + parent.size;
  const free: Range[] = [];
  let cursor = parent.start;
  for (const block of [...sorted, { start: end, size: 0n, v6: parent.v6 }]) {
    free.push(...wholeBlocks(cursor, block.start, parent.v6));
    if (block.start + block.size > cursor) cursor = block.start + block.size;
  }
  return free;
}

// Splits the gap from "from" up to "to" into the largest CIDR blocks that fit on their boundaries.
function wholeBlocks(from: bigint, to: bigint, v6: boolean): Range[] {
  const blocks: Range[] = [];
  while (from < to) {
    let size = 1n;
    while (from % (size * 2n) === 0n && from + size * 2n <= to) size *= 2n;
    blocks.push({ start: from, size, v6 });
    from += size;
  }
  return blocks;
}

// The free blocks of the given prefix inside a parent, lowest addresses first, at most "limit" of them.
export function freeBlocks(parent: Range, used: Range[], prefix: number, limit: number): Range[] {
  const size = 1n << BigInt(bitsOf(parent.v6) - prefix);
  const found: Range[] = [];
  for (const gap of freeRanges(parent, used)) {
    for (let start = gap.start; start + size <= gap.start + gap.size && found.length < limit; start += size) {
      found.push({ start, size, v6: parent.v6 });
    }
  }
  return found;
}

// How many free blocks of the given prefix fit inside a parent.
export function countFree(parent: Range, used: Range[], prefix: number): bigint {
  const size = 1n << BigInt(bitsOf(parent.v6) - prefix);
  return freeRanges(parent, used).reduce((sum, gap) => sum + gap.size / size, 0n);
}

// How many addresses, written for people: 65,536, or for huge IPv6 counts 2^64.
export function countLabel(size: bigint): string {
  if (size <= 10n ** 12n) return size.toLocaleString("en-US");
  const power = size.toString(2).length - 1;
  return size === 1n << BigInt(power) ? `2^${power}` : `about 2^${power}`;
}

// A part of a whole as a number from 0 to 1, for bars and strips.
export function fraction(part: bigint, whole: bigint): number {
  return whole === 0n ? 0 : Number((part * 1_000_000n) / whole) / 1_000_000;
}
