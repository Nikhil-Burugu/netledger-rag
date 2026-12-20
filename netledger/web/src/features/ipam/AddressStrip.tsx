// One block's address space as a strip: each piece inside it is a segment sized by its addresses.
// When you carve, a scan line sweeps the free space first, then the strip splits on a firm spring.
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { carveSpring, duration } from "../../styles/motion";
import styles from "./AddressStrip.module.css";
import type { Segment } from "./treeRows";

type Props = {
  segments: Segment[];
  firstAddress: string;
  lastAddress: string;
  justAdded: string[];
  scanTarget: string | null; // the free segment to sweep before a carve
  onScanDone: () => void;
};

export function AddressStrip({ segments, firstAddress, lastAddress, justAdded, scanTarget, onScanDone }: Props) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  const scanDone = useRef(onScanDone);
  useEffect(() => {
    scanDone.current = onScanDone;
  });

  useEffect(() => {
    if (!scanTarget) return;
    const box = scope.current;
    const segment = box?.querySelector<HTMLElement>(`[data-cidr="${scanTarget}"]`);
    const line = box?.querySelector<HTMLElement>("[data-scan]");
    if (reduce || !segment || !line) {
      scanDone.current();
      return;
    }
    const width = segment.offsetWidth;
    line.style.left = `${segment.offsetLeft}px`;
    const sweep = animate(
      line,
      { x: [0, width * 0.15, width * 0.85, width], opacity: [0, 1, 1, 0] },
      { duration: duration.scan, ease: "linear", times: [0, 0.15, 0.85, 1] },
    );
    sweep.then(() => scanDone.current());
    return () => sweep.stop();
  }, [scanTarget, reduce, animate, scope]);

  return (
    <div className={styles.wrap}>
      <div ref={scope} className={styles.box} aria-hidden="true">
        <div className={styles.strip}>
          {segments.map((s) => {
            const fresh = justAdded.indexOf(s.cidr);
            const pendingClass = s.pending === "remove" ? styles.removing : s.pending ? styles.pending : "";
            return (
              <motion.div
                key={s.cidr}
                data-cidr={s.cidr}
                layout
                className={`${styles.segment} ${styles[s.state]} ${pendingClass}`}
                style={{ flexGrow: s.share }}
                title={`${s.cidr}, ${s.name}`}
                initial={fresh >= 0 ? { opacity: 0, x: -3 * (fresh + 1) } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={{ ...carveSpring, delay: fresh >= 0 ? fresh * 0.024 : 0 }}
              />
            );
          })}
        </div>
        <span data-scan className={styles.scan} aria-hidden="true" />
      </div>
      <div className={styles.ends}>
        <span className="addr">{firstAddress}</span>
        <span className="addr">{lastAddress}</span>
      </div>
      <ul className={styles.legend} aria-label="What the colours mean">
        <li><span className={`${styles.key} ${styles.used}`} />Used</li>
        <li><span className={`${styles.key} ${styles.reserved}`} />Reserved</li>
        <li><span className={`${styles.key} ${styles.free}`} />Free</li>
        <li><span className={`${styles.key} ${styles.pending}`} />Pending</li>
      </ul>
    </div>
  );
}
