// The bar that floats at the bottom while you have changes that are not committed yet.
import { AnimatePresence, motion } from "motion/react";
import { Button } from "../../components/Button";
import { duration, ease } from "../../styles/motion";
import styles from "./PendingBar.module.css";

type Props = {
  count: number;
  onDiscard: () => void;
  onReview: () => void;
};

export function PendingBar({ count, onDiscard, onReview }: Props) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="pending-bar"
          className={styles.bar}
          role="region"
          aria-label="Pending changes"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
          transition={{ duration: duration.base, ease }}
        >
          <p className={styles.text}>
            <strong className={styles.count}>
              {count} pending {count === 1 ? "change" : "changes"}
            </strong>
            <span className={styles.muted}>Not saved until you commit.</span>
          </p>
          <Button onClick={onDiscard}>Discard</Button>
          <Button kind="commit" onClick={onReview}>
            Review and commit
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
