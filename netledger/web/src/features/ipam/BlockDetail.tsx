// The panel for the selected block: its name and address, its space as a strip, its details,
// and what you can do with it: carve inside it, edit it, or remove it (all pending until you commit).
import { Pencil, Scissors, Trash, Undo2 } from "lucide-react";
import { Button } from "../../components/Button";
import { DecodeText } from "../../components/DecodeText";
import { Panel } from "../../components/Panel";
import { StateLabel } from "../../components/StateLabel";
import { AddressStrip } from "./AddressStrip";
import { countInside, findBlock, keepBlock, removeBlock, removedWith } from "./blocksStore";
import { countLabel, firstAddress, lastAddress, parseCidr } from "./cidr";
import styles from "./BlockDetail.module.css";
import { segmentsOf } from "./treeRows";

type Props = {
  cidr: string;
  justAdded: string[];
  scanTarget: string | null;
  onScanDone: () => void;
  onCarve: () => void;
  onEdit: () => void;
  className?: string;
};

const WHERE = { azure: "Azure", "on-prem": "On-prem" } as const;

// What happens to a block being removed: it goes with the blocks inside it, or with a bigger block it sits in.
function removalNote(cidr: string) {
  const removal = removedWith(cidr);
  if (removal !== cidr) return `Will be removed with ${removal} when you commit. Keep it to keep ${removal} and everything in it.`;
  const inside = countInside(cidr);
  if (inside === 0) return "Will be removed when you commit.";
  return `Will be removed when you commit, with the ${inside} ${inside === 1 ? "block" : "blocks"} inside it.`;
}

export function BlockDetail({ cidr, justAdded, scanTarget, onScanDone, onCarve, onEdit, className = "" }: Props) {
  const block = findBlock(cidr);
  if (!block) return null;

  const range = parseCidr(cidr);
  const segments = segmentsOf(cidr);
  const total = (state: string) => segments.filter((s) => s.state === state).reduce((sum, s) => sum + s.size, 0n);
  const free = total("free");
  const facts: [string, string][] = [
    ["Site", block.site ?? "Not set"],
    ["Where", block.location ? WHERE[block.location] : "Not set"],
    ["Addresses", countLabel(range.size)],
    ["Free", countLabel(free)],
    ["Used", countLabel(total("used"))],
    ["Reserved", countLabel(total("reserved"))],
    ["VLAN", block.vlan ? `${block.vlan}${block.vlanType ? `, ${block.vlanType}` : ""}` : "Not set"],
    ["Gateway", block.gateway ?? "Not set"],
    ["Owner", block.owner || "Not set"],
    ["Kind", `${block.visibility === "public" ? "Public" : "Private"}, ${block.usage}`],
  ];
  const label = block.pending === "remove" ? "removing" : block.pending ? "pending" : block.state;

  return (
    <Panel title="Selected block" aside={<StateLabel state={label} />} className={className}>
      <div className={styles.heading}>
        <h3 className={styles.name}>{block.name}</h3>
        <DecodeText key={cidr} text={cidr} className={`addr ${styles.cidr}`} />
        {block.description && <p className={styles.description}>{block.description}</p>}
      </div>

      <AddressStrip
        segments={segments}
        firstAddress={firstAddress(range)}
        lastAddress={lastAddress(range)}
        justAdded={justAdded}
        scanTarget={scanTarget}
        onScanDone={onScanDone}
      />

      <dl className={styles.facts}>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="label">{name}</dt>
            <dd className={name === "Gateway" && block.gateway ? "addr" : undefined}>{value}</dd>
          </div>
        ))}
      </dl>

      {block.pending === "add" && <p className={styles.note}>New block, not committed yet. Commit it before carving inside it.</p>}
      {block.pending === "change" && <p className={styles.note}>Edited, not committed yet.</p>}
      {block.pending === "remove" && <p className={styles.note}>{removalNote(cidr)}</p>}

      <div className={styles.actions}>
        <Button kind="primary" onClick={onCarve} disabled={block.pending === "add" || block.pending === "remove" || free === 0n}>
          <Scissors size={14} strokeWidth={2} aria-hidden="true" />
          Carve
        </Button>
        <Button onClick={onEdit} disabled={block.pending === "remove"}>
          <Pencil size={14} strokeWidth={2} aria-hidden="true" />
          Edit
        </Button>
        {block.pending === "remove" ? (
          <Button onClick={() => keepBlock(cidr)}>
            <Undo2 size={14} strokeWidth={2} aria-hidden="true" />
            Keep it
          </Button>
        ) : (
          <Button onClick={() => removeBlock(cidr)}>
            <Trash size={14} strokeWidth={2} aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>
    </Panel>
  );
}
