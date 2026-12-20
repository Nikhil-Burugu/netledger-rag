// The Carve dialog: pick a block size, how many, and a name. It lists every free block of that size
// inside the parent. The next free ones are picked for you; click another block to start there instead.
// Works for IPv4 and IPv6.
import { memo, useEffect, useMemo, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import form from "../../components/Form.module.css";
import { freeToCarve } from "./blocksStore";
import { countLabel, parseCidr, prefixLength } from "./cidr";

type Props = {
  isOpen: boolean;
  parentCidr: string;
  onClose: () => void;
  onCarve: (cidrs: string[], name: string) => void;
};

export function CarveDialog({ isOpen, parentCidr, onClose, onCarve }: Props) {
  const parent = parseCidr(parentCidr);
  const parentPrefix = prefixLength(parent);
  const maxBits = parent.v6 ? 128 : 32;
  const sizes = Array.from({ length: Math.min(maxBits, parentPrefix + 16) - parentPrefix }, (_, i) => parentPrefix + 1 + i);
  const suggested = parent.v6 ? Math.min(64, parentPrefix + 16) : Math.min(parentPrefix + 4, 30);
  const firstChoice = Math.max(parentPrefix + 1, Math.min(suggested, maxBits));

  const [prefix, setPrefix] = useState(firstChoice);
  const [count, setCount] = useState(1);
  const [name, setName] = useState("");
  const [start, setStart] = useState<string | null>(null); // the block you clicked; until then, the first free one

  // Start fresh each time the dialog opens.
  useEffect(() => {
    if (!isOpen) return;
    setPrefix(firstChoice);
    setCount(1);
    setName("");
    setStart(null);
  }, [isOpen, firstChoice]);

  // Worked out again only when the size changes; nothing else can change while the dialog is open.
  const free = useMemo(() => (isOpen ? freeToCarve(parentCidr, prefix) : { cidrs: [], total: 0n }), [isOpen, parentCidr, prefix]);
  const from = start ? Math.max(0, free.cidrs.indexOf(start)) : 0;
  const picks = free.cidrs.slice(from, from + count);
  const noRoom = picks.length < count;
  const canCarve = !noRoom && name.trim() !== "";

  const blocks = (n: number) => `${n} /${prefix} ${n === 1 ? "block" : "blocks"}`;
  const newName = (place: number) => `${name.trim() || "New block"}${count > 1 ? ` ${place + 1}` : ""}`;

  return (
    <Dialog isOpen={isOpen} title={`Carve ${parentCidr}`} onClose={onClose}>
      <form
        className={form.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (canCarve) onCarve(picks, name.trim());
        }}
      >
        <div className={form.grid}>
          <label className={form.field} htmlFor="carve-size">
            <span className="label">Block size</span>
            <select id="carve-size" className={`${form.input} ${form.mono}`} value={prefix}
              onChange={(e) => { setPrefix(Number(e.target.value)); setStart(null); }}>
              {sizes.map((p) => (
                <option key={p} value={p}>
                  /{p} ({countLabel(1n << BigInt(maxBits - p))} addresses)
                </option>
              ))}
            </select>
          </label>
          <label className={form.field} htmlFor="carve-count">
            <span className="label">How many</span>
            <input id="carve-count" className={form.input} type="number" min={1} max={16} value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(16, Number(e.target.value) || 1)))} />
          </label>
        </div>

        <label className={form.field} htmlFor="carve-name">
          <span className="label">Name</span>
          <input id="carve-name" className={form.input} type="text" placeholder="For example: Floor cameras" value={name}
            onChange={(e) => setName(e.target.value)} />
          {count > 1 && <span className={form.hint}>Each block gets the name plus a number.</span>}
        </label>

        <div className={form.field} role="radiogroup" aria-labelledby="carve-free">
          <span className="label" id="carve-free">Free /{prefix} blocks ({countLabel(free.total)})</span>
          {free.cidrs.length > 0 && (
            <ul className={`${form.list} ${form.choices}`}>
              {free.cidrs.map((cidr, i) => {
                const place = i - from; // 0 for the first block picked, 1 for the next, and so on
                const picked = place >= 0 && place < count;
                return <FreeRow key={cidr} cidr={cidr} isStart={i === from} takenAs={picked ? newName(place) : undefined} onPick={setStart} />;
              })}
              {free.total > BigInt(free.cidrs.length) && (
                <li className={form.hint}>
                  {countLabel(free.total - BigInt(free.cidrs.length))} more not shown. Pick a bigger size to see fewer, larger blocks.
                </li>
              )}
            </ul>
          )}
          {noRoom ? (
            <p className={form.error}>
              {free.total < BigInt(count)
                ? `Not enough free space for ${blocks(count)} in ${parentCidr}. Pick a smaller size or fewer blocks.`
                : `Only ${blocks(picks.length)} free from ${picks[0]} onward. Click an earlier block, or ask for fewer.`}
            </p>
          ) : (
            <span className={form.hint}>
              {count === 1 ? "Click a block to take it instead." : `Click a block to start the ${count} there instead.`}
            </span>
          )}
        </div>

        <div className={form.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" disabled={!canCarve}>
            Add to pending
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

type RowProps = { cidr: string; isStart: boolean; takenAs?: string; onPick: (cidr: string) => void };

// One free block in the list, with the name it will get if it is taken. A row is drawn again only
// when it changes, so typing a name stays quick even with thousands of rows.
const FreeRow = memo(function FreeRow({ cidr, isStart, takenAs, onPick }: RowProps) {
  return (
    <li className={takenAs ? form.pendingItem : undefined}>
      <label className={form.choice}>
        <input type="radio" name="carve-start" checked={isStart} onChange={() => onPick(cidr)} />
        <span className="addr">{cidr}</span>
        {takenAs && <span className={form.hint}>{takenAs}</span>}
      </label>
    </li>
  );
});
