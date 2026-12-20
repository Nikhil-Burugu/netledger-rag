// The Commit dialog: lists your pending changes and asks for a short message saying why.
// It sends them to the server as one commit. If the server refuses one change, it says which
// and why, and nothing is saved.
import { useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import form from "../../components/Form.module.css";
import { countInside, findBlock } from "./blocksStore";
import { describePending } from "./changeText";
import type { Change } from "./types";

type Props = {
  isOpen: boolean;
  pending: Change[];
  suggested?: string; // a message to start from, such as the one Reconcile writes
  onClose: () => void;
  onCommit: (message: string) => Promise<void>;
};

export function CommitDialog({ isOpen, pending, suggested = "", onClose, onCommit }: Props) {
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState<{ text: string; change?: number } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMessage(suggested);
      setProblem(null);
    }
  }, [isOpen]);

  async function commit() {
    if (!message.trim()) return;
    setSaving(true);
    try {
      await onCommit(message.trim());
    } catch (e) {
      setProblem(e instanceof ApiError ? { text: e.message, change: e.change } : { text: String(e) });
    } finally {
      setSaving(false);
    }
  }

  const count = pending.length;
  const nameOf = (cidr: string) => findBlock(cidr)?.name ?? "";

  return (
    <Dialog isOpen={isOpen} title="Review and commit" onClose={onClose}>
      <form className={form.form} onSubmit={(e) => { e.preventDefault(); commit(); }}>
        <div className={form.field}>
          <span className="label">Pending changes</span>
          <ul className={form.list}>
            {pending.map((change, i) => {
              const line = describePending(change, nameOf, countInside);
              return (
                <li key={i} className={problem?.change === i ? form.errorItem : form.pendingItem}>
                  <span><strong>{line.verb}</strong> <span className="addr">{line.subject}</span></span>
                  <span>{line.detail}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <label className={form.field} htmlFor="commit-message">
          <span className="label">Commit message</span>
          <input id="commit-message" className={form.input} type="text" placeholder="For example: Two /20s for floor cameras"
            value={message} onChange={(e) => setMessage(e.target.value)} />
          <span className={form.hint}>Say why, so the commit log makes sense later.</span>
        </label>

        {problem && <p className={form.error} role="alert">Not saved: {problem.text}</p>}

        <div className={form.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="commit" type="submit" disabled={!message.trim() || count === 0 || saving}>
            {saving ? "Committing" : `Commit ${count} ${count === 1 ? "change" : "changes"}`}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
