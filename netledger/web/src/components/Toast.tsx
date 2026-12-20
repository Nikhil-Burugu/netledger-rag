// A short message in the corner that fades away by itself, for example after a commit.
import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { duration, ease } from "../styles/motion";
import styles from "./Toast.module.css";

type Props = {
  message: string | null;
  onDone: () => void;
};

export function Toast({ message, onDone }: Props) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => done.current(), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  return createPortal(
    <div className={styles.corner} role="status" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            className={styles.toast}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
            transition={{ duration: duration.base, ease }}
          >
            <Check size={16} strokeWidth={2} className={styles.icon} aria-hidden="true" />
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
