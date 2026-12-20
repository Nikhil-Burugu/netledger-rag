// The Blocks screen: the block tree on the left, the selected block on the right, and the
// add, carve, edit, remove and commit steps. Blocks come from the NetLedger server.
// Select mode ticks several blocks in the tree to remove them together, for bulk clean-ups.
import { ListChecks, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { Toast } from "../../components/Toast";
import { BlockDetail } from "./BlockDetail";
import { BlockFormDialog } from "./BlockFormDialog";
import { BlockTree } from "./BlockTree";
import styles from "./BlocksPage.module.css";
import {
  addBlock, allVLANTypes, carve, commitPending, discardPending, editBlock, findBlock, getTree, loadBlocks, newBlock,
  removeBlocks, selectBlock, toggleBlock, useBlocks,
} from "./blocksStore";
import { BulkRemovePanel, removalSummary } from "./BulkRemovePanel";
import { CarveDialog } from "./CarveDialog";
import { contains, parseCidr } from "./cidr";
import { CommitDialog } from "./CommitDialog";
import { PendingBar } from "./PendingBar";
import { segmentsOf, treeRows } from "./treeRows";
import type { BlockFields } from "./types";

type Scan = { target: string; apply: () => void };
type Form = { mode: "add" | "edit"; initial: BlockFields };

const EMPTY = newBlock();

// Just a block's values, without the extra bits the screen keeps about it.
const fieldsOf = ({ cidr, name, state, site, location, visibility, usage, owner, vlan, vlanType, gateway, description }: BlockFields): BlockFields =>
  ({ cidr, name, state, site, location, visibility, usage, owner, vlan, vlanType, gateway, description });

export function BlocksPage() {
  const blocks = useBlocks();
  const [form, setForm] = useState<Form | null>(null);
  const [carveOpen, setCarveOpen] = useState(false);
  const [commitOpen, setCommitOpen] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[] | null>(null); // the blocks ticked in Select mode; null when not selecting
  const lastChecked = useRef<string | null>(null);

  const rows = treeRows(blocks.expanded);
  const selected = blocks.selected && findBlock(blocks.selected) ? blocks.selected : null;

  function toggleSelectMode() {
    setChecked(checked ? null : []);
    lastChecked.current = null;
  }

  // Ticks or unticks a block. A Shift-click ticks every block between it and the one clicked before.
  function check(cidr: string, range: boolean) {
    if (!checked) return;
    const order = rows.filter((r) => r.pending !== "remove").map((r) => r.cidr);
    const from = lastChecked.current ? order.indexOf(lastChecked.current) : -1;
    if (range && from >= 0) {
      const to = order.indexOf(cidr);
      setChecked([...new Set([...checked, ...order.slice(Math.min(from, to), Math.max(from, to) + 1)])]);
    } else {
      setChecked(checked.includes(cidr) ? checked.filter((c) => c !== cidr) : [...checked, cidr]);
    }
    lastChecked.current = cidr;
  }

  function removeChecked() {
    if (!checked) return;
    setToast(removalSummary(checked));
    removeBlocks(checked);
    setChecked(null);
  }

  // Close the dialog, sweep the scan line over the free space the carve lands in, then add the blocks.
  function startCarve(cidrs: string[], name: string) {
    if (!selected) return;
    setCarveOpen(false);
    const first = parseCidr(cidrs[0]);
    const gap = segmentsOf(selected).find((s) => s.state === "free" && contains(parseCidr(s.cidr), first));
    const apply = () => carve(selected, cidrs, name);
    if (gap) setScan({ target: gap.cidr, apply });
    else apply();
  }

  function finishScan() {
    scan?.apply();
    setScan(null);
  }

  function openEdit() {
    const block = selected ? findBlock(selected) : undefined;
    if (block) setForm({ mode: "edit", initial: fieldsOf(block) });
  }

  function saveForm(fields: BlockFields): string | null {
    if (!form) return null;
    if (form.mode === "add") return addBlock(fields);
    editBlock(form.initial.cidr, fields);
    return null;
  }

  async function commit(message: string) {
    const count = blocks.pending.length;
    await commitPending(message);
    setCommitOpen(false);
    setToast(`Committed ${count} ${count === 1 ? "change" : "changes"}: ${message}`);
  }

  const addButton = (
    <Button kind="primary" onClick={() => setForm({ mode: "add", initial: EMPTY })}>
      <Plus size={14} strokeWidth={2} aria-hidden="true" />
      Add block
    </Button>
  );

  const treeAside = (
    <div className={styles.aside}>
      <span className={styles.count}>{getTree().roots.length} root blocks</span>
      <Button onClick={toggleSelectMode} aria-pressed={checked !== null}>
        {checked ? <X size={14} strokeWidth={2} aria-hidden="true" /> : <ListChecks size={14} strokeWidth={2} aria-hidden="true" />}
        {checked ? "Cancel" : "Select"}
      </Button>
    </div>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Blocks"
        lead="Your IP space, carved into blocks. Open a block to see the blocks inside it, or select one to see its free space."
        actions={addButton}
      />

      {blocks.status === "error" && (
        <Panel title="Cannot load blocks">
          <p className={styles.problem}>{blocks.error}</p>
          <div>
            <Button onClick={loadBlocks}>Try again</Button>
          </div>
        </Panel>
      )}

      {blocks.status === "ready" && rows.length === 0 && (
        <Panel title="No blocks yet">
          <p className={styles.empty}>
            Add your first root block, for example 10.0.0.0/8 or 172.16.0.0/12. Everything else gets carved inside it.
          </p>
        </Panel>
      )}

      {rows.length > 0 && (
        <div className={styles.layout}>
          <Panel title="All blocks" aside={treeAside}>
            <BlockTree rows={rows} selected={selected} justAdded={blocks.justAdded} checked={checked}
              onToggle={toggleBlock} onSelect={selectBlock} onCheck={check} />
          </Panel>

          {checked && <BulkRemovePanel className={styles.detail} checked={checked} onRemove={removeChecked} />}
          {!checked && selected && (
            <BlockDetail
              className={styles.detail}
              cidr={selected}
              justAdded={blocks.justAdded}
              scanTarget={scan?.target ?? null}
              onScanDone={finishScan}
              onCarve={() => setCarveOpen(true)}
              onEdit={openEdit}
            />
          )}
        </div>
      )}

      <PendingBar count={blocks.pending.length} onDiscard={discardPending} onReview={() => setCommitOpen(true)} />

      {selected && <CarveDialog isOpen={carveOpen} parentCidr={selected} onClose={() => setCarveOpen(false)} onCarve={startCarve} />}
      <BlockFormDialog
        isOpen={form !== null}
        mode={form?.mode ?? "add"}
        initial={form?.initial ?? EMPTY}
        sites={blocks.sites}
        vlanTypes={allVLANTypes()}
        onClose={() => setForm(null)}
        onSave={saveForm}
      />
      <CommitDialog isOpen={commitOpen} pending={blocks.pending} onClose={() => setCommitOpen(false)} onCommit={commit} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
