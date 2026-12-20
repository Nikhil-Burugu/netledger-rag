// A row of tabs. The underline slides across to the tab you pick.
import { motion } from "motion/react";
import { duration, ease } from "../styles/motion";
import styles from "./Tabs.module.css";

type Props<T extends string> = {
  group: string; // a name for this set of tabs, so its underline slides on its own
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
};

export function Tabs<T extends string>({ group, tabs, active, onChange }: Props<T>) {
  return (
    <div className={styles.tabs} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          className={styles.tab}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.id === active && (
            <motion.span
              layoutId={`tabs-${group}`}
              className={styles.underline}
              aria-hidden="true"
              transition={{ duration: duration.base, ease }}
            />
          )}
        </button>
      ))}
    </div>
  );
}
