// A console panel: a framed box with a title row. Most screens are built from these.
import type { ReactNode } from "react";
import styles from "./Panel.module.css";

type Props = {
  title: string;
  aside?: ReactNode; // anything shown at the right end of the title row
  children: ReactNode;
  className?: string;
};

export function Panel({ title, aside, children, className = "" }: Props) {
  return (
    <section className={`${styles.panel} ${className}`} aria-label={title}>
      <header className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
