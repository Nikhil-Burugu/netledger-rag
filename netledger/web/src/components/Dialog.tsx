// A floating dialog: see-through glass over a dimmed page. It appears out of a blur,
// closes with Escape or a click outside, and puts the cursor in its first field.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { duration, ease, lookupBlurPx } from "../styles/motion";
import styles from "./Dialog.module.css";

type Props = {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
};

export function Dialog({ isOpen, title, onClose, children, width = 460 }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus());
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, [isOpen]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="backdrop"
          className={styles.backdrop}
          onMouseDown={() => close.current()}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.base, ease }}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={styles.panel}
            style={{ width: `min(${width}px, calc(100vw - 32px))` }}
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.98, filter: `blur(${lookupBlurPx}px)` }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
            transition={{ duration: duration.appear, ease }}
          >
            <h2 className={styles.title}>{title}</h2>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
