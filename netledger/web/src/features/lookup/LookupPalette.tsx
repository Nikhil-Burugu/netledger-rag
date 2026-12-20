// The Ctrl+K lookup: a glass panel that appears out of a blur.
// Type an IP, a CIDR, a site or a name. For an address it shows the chain of blocks that hold it,
// from the root down, decoding step by step. Enter or a click opens the block on the Blocks screen.
import { Search } from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { DecodeText } from "../../components/DecodeText";
import { duration, ease, lookupBlurPx, stagger, tiltMaxDegrees } from "../../styles/motion";
import { revealBlock, useBlocks, type ViewBlock } from "../ipam/blocksStore";
import { lookup } from "./lookup";
import styles from "./LookupPalette.module.css";

const EXAMPLES = ["172.20.4.37", "Headquarters", "2001:db8:100::1"];

type Props = { isOpen: boolean; onClose: () => void };

export function LookupPalette({ isOpen, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  useBlocks(); // look things up again whenever the blocks change

  // The glass tilts slightly towards the mouse.
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(tiltX, { stiffness: 300, damping: 30 });
  const rotateY = useSpring(tiltY, { stiffness: 300, damping: 30 });

  const result = lookup(query);
  const items: ViewBlock[] = result.kind === "path" ? result.path : result.kind === "matches" ? result.matches.slice(0, 8) : [];

  useEffect(() => {
    setActive(result.kind === "path" ? items.length - 1 : 0);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  // Start empty each time it opens, put the cursor in the box, and close with Escape.
  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => input.current?.focus());
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(block: ViewBlock) {
    revealBlock(block.cidr);
    navigate("/ipam/blocks");
    onClose();
  }

  function onKeyDown(key: string) {
    if (key === "ArrowDown") setActive((a) => Math.min(a + 1, items.length - 1));
    if (key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
    if (key === "Enter" && items[active]) open(items[active]);
  }

  function tilt(e: PointerEvent<HTMLDivElement>) {
    if (reduce) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    tiltX.set(-y * 2 * tiltMaxDegrees);
    tiltY.set(x * 2 * tiltMaxDegrees);
  }

  function untilt() {
    tiltX.set(0);
    tiltY.set(0);
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="lookup"
          className={styles.backdrop}
          onMouseDown={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.base, ease }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Lookup"
            className={styles.panel}
            style={{ rotateX, rotateY, transformPerspective: 900 }}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerMove={tilt}
            onPointerLeave={untilt}
            initial={{ opacity: 0, scale: 0.98, filter: `blur(${lookupBlurPx}px)` }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
            transition={{ duration: duration.appear, ease }}
          >
            <div className={styles.inputRow}>
              <Search size={18} strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={input}
                className={styles.input}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) e.preventDefault();
                  onKeyDown(e.key);
                }}
                placeholder="Type an IP, CIDR, site, name or VLAN"
                aria-label="Look up an IP, CIDR, site, name or VLAN"
                spellCheck={false}
                autoComplete="off"
              />
              <kbd className={styles.kbd}>Esc</kbd>
            </div>

            <div className={styles.results}>
              {result.kind === "empty" && (
                <>
                  <p className={styles.message}>Try one of these:</p>
                  <div className={styles.examples}>
                    {EXAMPLES.map((example) => (
                      <button key={example} type="button" className={styles.example} onClick={() => setQuery(example)}>
                        {example}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {result.kind === "none" && (
                <p className={styles.message}>Nothing matches "{query.trim()}". Try an IP such as 172.20.4.37, or a site name.</p>
              )}

              {items.length > 0 && (
                <ol className={result.kind === "path" ? styles.path : styles.list}>
                  {items.map((block, i) => (
                    <motion.li
                      key={block.cidr}
                      className={`${styles.step} ${i === active ? styles.active : ""}`}
                      style={result.kind === "path" ? { paddingLeft: 10 + i * 16 } : undefined}
                      onClick={() => open(block)}
                      onMouseEnter={() => setActive(i)}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: duration.base, ease, delay: i * stagger.pathStep }}
                    >
                      <DecodeText text={block.cidr} delay={i * stagger.pathStep} className="addr" />
                      <span className={styles.what}>
                        {block.name}
                        {block.site && block.site !== block.name ? `, ${block.site}` : ""}
                      </span>
                    </motion.li>
                  ))}
                </ol>
              )}
            </div>

            <p className={styles.footer}>Up and down to move, Enter to open the block, Esc to close</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
