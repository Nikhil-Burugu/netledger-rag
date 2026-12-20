// A small label that says what state something is in: Used, Free, Reserved, Pending, Removing or Live.
import styles from "./StateLabel.module.css";

export type LabelState = "used" | "free" | "reserved" | "pending" | "removing" | "live";

const TEXT: Record<LabelState, string> = {
  used: "Used",
  free: "Free",
  reserved: "Reserved",
  pending: "Pending",
  removing: "Removing",
  live: "Live",
};

export function StateLabel({ state }: { state: LabelState }) {
  return <span className={`${styles.label} ${styles[state]}`}>{TEXT[state]}</span>;
}
