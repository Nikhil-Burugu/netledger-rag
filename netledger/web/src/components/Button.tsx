// NetLedger's three buttons: primary (ink), secondary (outline) and commit (violet).
// Commit is only for saving your pending changes.
import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: "primary" | "secondary" | "commit";
};

export function Button({ kind = "secondary", className = "", ...rest }: Props) {
  return <button type="button" className={`${styles.button} ${styles[kind]} ${className}`} {...rest} />;
}
