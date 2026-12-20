// The panel shown in Select mode, in place of the selected block: the blocks you ticked in the tree,
// how many blocks go in all (the blocks inside them go too), and the button that removes them.
import { Trash } from "lucide-react";
import { Button } from "../../components/Button";
import form from "../../components/Form.module.css";
import { Panel } from "../../components/Panel";
import styles from "./BlockDetail.module.css";
import { countRemoval, findBlock } from "./blocksStore";

type Props = {
  checked: string[];
  onRemove: () => void;
  className?: string;
};

// For example "5 blocks will be removed when you commit, including 3 inside the ones you selected."
export function removalSummary(checked: string[]) {
  const total = countRemoval(checked);
  const extra = total - checked.length;
  return `${total} ${total === 1 ? "block" : "blocks"} will be removed when you commit${extra ? `, including ${extra} inside the ones you selected` : ""}.`;
}

export function BulkRemovePanel({ checked, onRemove, className = "" }: Props) {
  return (
    <Panel title="Remove blocks" aside={<span className={form.hint}>{checked.length} selected</span>} className={className}>
      {checked.length === 0 ? (
        <p className={styles.note}>Click the blocks to remove in the tree. Shift-click selects every block between two you click.</p>
      ) : (
        <>
          <ul className={form.list}>
            {checked.map((cidr) => (
              <li key={cidr}>
                <span className="addr">{cidr}</span>
                <span>{findBlock(cidr)?.name}</span>
              </li>
            ))}
          </ul>
          <p className={styles.note}>{removalSummary(checked)}</p>
        </>
      )}
      <div className={styles.actions}>
        <Button kind="primary" onClick={onRemove} disabled={checked.length === 0}>
          <Trash size={14} strokeWidth={2} aria-hidden="true" />
          Remove selected
        </Button>
      </div>
    </Panel>
  );
}
