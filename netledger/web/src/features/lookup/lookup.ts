// Finds what you typed in the lookup, among the blocks on screen (pending ones included):
// - an IP or a CIDR (IPv4 or IPv6): the chain of blocks that hold it, from the root down
// - anything else: blocks whose address, name or site contains what you typed,
//   and blocks on that VLAN when you type a number such as 120 or "vlan 120"
// The Lookup screen can also narrow the search to one site, one VLAN type, or both.
import { getTree, type ViewBlock } from "../ipam/blocksStore";
import { contains, parseAddress, parseCidr, type Range } from "../ipam/cidr";

export type LookupResult =
  | { kind: "empty" }
  | { kind: "path"; path: ViewBlock[] }
  | { kind: "matches"; matches: ViewBlock[] }
  | { kind: "none" };

export function lookup(query: string): LookupResult {
  const text = query.trim();
  if (!text) return { kind: "empty" };
  const tree = getTree();

  const range = asRange(text);
  if (range) {
    const path: ViewBlock[] = [];
    const holder = (blocks: ViewBlock[]) => blocks.find((b) => contains(parseCidr(b.cidr), range));
    for (let block = holder(tree.roots); block; block = holder(tree.children.get(block.cidr) ?? [])) {
      path.push(block);
    }
    return path.length > 0 ? { kind: "path", path } : { kind: "none" };
  }

  const words = text.toLowerCase();
  const vlan = words.match(/^(?:vlan\s*)?(\d+)$/)?.[1];
  const matches = [...tree.byCidr.values()].filter(
    (b) => (vlan !== undefined && b.vlan === Number(vlan)) || `${b.cidr} ${b.name} ${b.site ?? ""}`.toLowerCase().includes(words),
  );
  return matches.length > 0 ? { kind: "matches", matches } : { kind: "none" };
}

// Keeps only the blocks at one site and of one VLAN type (such as Data or Voice). Either can be left
// empty to mean any. With nothing typed, it lists every block that fits them.
// Also says whether the blocks are the chain that holds a typed address.
export function lookupIn(query: string, site: string, vlanType: string) {
  const found = lookup(query);
  const blocks =
    found.kind === "path" ? found.path
    : found.kind === "matches" ? found.matches
    : found.kind === "empty" && (site || vlanType) ? [...getTree().byCidr.values()]
    : [];
  const rows = blocks.filter((b) => (!site || b.site === site) && (!vlanType || b.vlanType === vlanType));
  return { rows, isPath: found.kind === "path" };
}

// Reads "172.20.4.37", "2001:db8::1" or a CIDR. A typed CIDR may start anywhere inside its block.
function asRange(text: string): Range | null {
  try {
    const [ip, bits] = text.split("/");
    const { value, v6 } = parseAddress(ip);
    if (bits === undefined) return { start: value, size: 1n, v6 };
    const max = v6 ? 128 : 32;
    if (!/^\d+$/.test(bits) || Number(bits) > max) return null;
    const size = 1n << BigInt(max - Number(bits));
    return { start: value - (value % size), size, v6 };
  } catch {
    return null;
  }
}
