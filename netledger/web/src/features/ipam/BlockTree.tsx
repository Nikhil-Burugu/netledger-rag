// The "dropdown subnetting" tree: every block, and when you open one, the blocks inside it.
// Free space is not listed here; it shows in the selected block's address strip and in Carve.
// New blocks arrive one after another and decode into place; the selected block gets an outline.
// Pending blocks are orange; blocks you are removing are crossed out until you commit.
// In Select mode each block has a checkbox, and a click ticks it instead of opening it.
import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { DecodeText } from "../../components/DecodeText";
import { StateLabel } from "../../components/StateLabel";
import { carveSpring, duration, ease, stagger } from "../../styles/motion";
import styles from "./BlockTree.module.css";
import type { TreeRow } from "./treeRows";

type Props = {
  rows: TreeRow[];
  selected: string | null;
  justAdded: string[];
  checked: string[] | null; // the blocks ticked in Select mode; null when not selecting
  onToggle: (cidr: string) => void;
  onSelect: (cidr: string) => void;
  onCheck: (cidr: string, range: boolean) => void;
};

export function BlockTree({ rows, selected, justAdded, checked, onToggle, onSelect, onCheck }: Props) {
  // Keep the selected block in view when the selection changes, for example after the lookup.
  // (Not on first load, so the page opens at the top.)
  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    if (selected) document.querySelector(`[data-row="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  // A block can be ticked unless it is already being removed.
  const canCheck = (row: TreeRow) => checked !== null && row.pending !== "remove";

  function choose(row: TreeRow, range: boolean) {
    if (checked === null) onSelect(row.cidr);
    else if (canCheck(row)) onCheck(row.cidr, range);
  }

  function onKey(row: TreeRow, e: KeyboardEvent) {
    if (e.key === "Enter" || (e.key === " " && checked !== null)) {
      e.preventDefault();
      choose(row, e.shiftKey);
    }
    if (e.key === "ArrowRight" && row.canOpen && !row.isOpen) onToggle(row.cidr);
    if (e.key === "ArrowLeft" && row.isOpen) onToggle(row.cidr);
  }

  return (
    <div className={styles.tree} role="tree" aria-label="IP blocks">
      <div className={styles.head} aria-hidden="true">
        <span>Block</span>
        <span>Name</span>
        <span className={styles.site}>Site</span>
        <span>State</span>
        <span>Carved</span>
        <span className={styles.right}>Addresses</span>
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        {rows.map((row) => {
          const fresh = justAdded.indexOf(row.cidr);
          const isSelected = checked === null && selected === row.cidr;
          const isChecked = checked?.includes(row.cidr) ?? false;
          const pendingClass = row.pending === "remove" ? styles.removing : row.pending || isChecked ? styles.pending : "";
          return (
            <motion.div
              key={row.cidr}
              data-row={row.cidr}
              layout="position"
              role="treeitem"
              aria-level={row.depth + 1}
              aria-expanded={row.canOpen ? row.isOpen : undefined}
              aria-selected={isSelected}
              aria-checked={canCheck(row) ? isChecked : undefined}
              tabIndex={0}
              className={`${styles.row} ${pendingClass} ${isSelected ? "brackets" : ""}`}
              onClick={(e) => choose(row, e.shiftKey)}
              onKeyDown={(e) => onKey(row, e)}
              initial={{ opacity: 0, y: fresh >= 0 ? -6 : -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
              transition={fresh >= 0 ? { ...carveSpring, delay: fresh * stagger.rows } : { duration: duration.base, ease, layout: carveSpring }}
            >
              <span className={styles.block} style={{ paddingLeft: row.depth * 16 }}>
                {checked !== null && (
                  <input type="checkbox" className={styles.check} checked={isChecked} disabled={!canCheck(row)} readOnly tabIndex={-1} aria-hidden="true" />
                )}
                {row.canOpen ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.chevron}
                    aria-label={row.isOpen ? `Close ${row.cidr}` : `Open ${row.cidr}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggle(row.cidr);
                    }}
                  >
                    <ChevronRight size={14} strokeWidth={2} className={row.isOpen ? styles.open : ""} aria-hidden="true" />
                  </button>
                ) : (
                  <span className={styles.chevronSpace} />
                )}
                {fresh >= 0 ? (
                  <DecodeText text={row.cidr} delay={fresh * stagger.rows} className="addr" />
                ) : (
                  <span className="addr">{row.cidr}</span>
                )}
              </span>
              <span className={styles.name}>{row.name}</span>
              <span className={`${styles.site} ${styles.siteText}`}>{row.site ?? ""}</span>
              <span>
                <StateLabel state={row.pending === "remove" ? "removing" : row.pending ? "pending" : row.state} />
              </span>
              <span><CarvedBar value={row.carved} /></span>
              <span className={styles.right}>{row.sizeLabel}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// How much of a block is split into smaller blocks, measured from its own children.
function CarvedBar({ value }: { value: number }) {
  const percent = Math.round(value * 100);
  return (
    <span className={styles.carved} title={`${percent}% split into smaller blocks`}>
      <span className={styles.track}>
        <span className={styles.fill} style={{ transform: `scaleX(${value})` }} />
      </span>
      <span className={styles.percent}>{percent}%</span>
    </span>
  );
}
