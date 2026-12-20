// The title and one-line description at the top of a screen, with room for buttons on the right.
import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

type Props = { title: string; lead: string; actions?: ReactNode };

export function PageHeader({ title, lead, actions }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{lead}</p>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
