// The commit log: every saved commit, newest first, with its message, who made it, when, and what
// it changed. Nothing in NetLedger changes without a commit, so this is the full history.
import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { getJSON } from "../../api/client";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { duration, ease, stagger } from "../../styles/motion";
import { describeRecord } from "../ipam/changeText";
import type { Commit } from "../ipam/types";
import styles from "./CommitsPage.module.css";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export function CommitsPage() {
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    getJSON<{ commits: Commit[] }>("/api/commits")
      .then((data) => {
        setCommits(data.commits);
        setOpen(data.commits[0]?.id ?? null);
      })
      .catch((e) => setProblem(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <div className={styles.page}>
      <PageHeader title="Commits" lead="Every saved change, newest first. Nothing in NetLedger changes without a commit, so this is the full history." />
      <Panel title="Commit log" aside={commits && <span className={styles.count}>{commits.length} commits</span>}>
        {problem && <p className={styles.problem}>{problem}</p>}
        {commits?.length === 0 && <p className={styles.muted}>No commits yet.</p>}
        <ol className={styles.list}>
          {commits?.map((commit, i) => (
            <motion.li
              key={commit.id}
              className={styles.commit}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: duration.base, ease, delay: Math.min(i, 12) * stagger.rows }}
            >
              <button
                type="button"
                className={styles.head}
                aria-expanded={open === commit.id}
                onClick={() => setOpen(open === commit.id ? null : commit.id)}
              >
                <ChevronRight size={14} strokeWidth={2} className={open === commit.id ? styles.turned : styles.chevron} aria-hidden="true" />
                <span className={styles.message}>{commit.message}</span>
                <span className={styles.meta}>
                  #{commit.id} by {commit.author}, {when(commit.createdAt)}
                </span>
                <span className={styles.changeCount}>
                  {commit.changes.length} {commit.changes.length === 1 ? "change" : "changes"}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {open === commit.id && (
                  <motion.ul
                    key="changes"
                    className={styles.changes}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: duration.hover, ease: "easeIn" } }}
                    transition={{ duration: duration.base, ease }}
                  >
                    {commit.changes.map((record, j) => {
                      const line = describeRecord(record);
                      return (
                        <li key={j} className={styles.change}>
                          <span className={styles.verb}>{line.verb}</span>
                          <span className="addr">{line.subject}</span>
                          <span className={styles.detail}>{line.detail}</span>
                          {line.fields && line.fields.length > 0 && (
                            <ul className={styles.fields}>
                              {line.fields.map((field) => <li key={field}>{field}</li>)}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </motion.ul>
                )}
              </AnimatePresence>
            </motion.li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
