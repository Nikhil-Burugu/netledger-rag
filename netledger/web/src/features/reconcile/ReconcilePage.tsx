// The Reconcile screen: compares what is live in Azure with IPAM (on-prem comes next).
// Scan only reads Azure. Tick the differences to fix and press Reconcile: the changes are shown
// for review and saved as one commit, like every other change.
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import form from "../../components/Form.module.css";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { Tabs } from "../../components/Tabs";
import { Toast } from "../../components/Toast";
import { loadBlocks } from "../ipam/blocksStore";
import { CommitDialog } from "../ipam/CommitDialog";
import { commitChanges, readComparison, scanNow, type Comparison, type Difference, type Source } from "./reconcile";
import styles from "./ReconcilePage.module.css";

type Kind = Difference["kind"];

const KINDS: { id: Kind; one: string; many: string }[] = [
  { id: "missing", one: "Missing in IPAM", many: "Missing in IPAM" },
  { id: "differs", one: "Details differ", many: "Details differ" },
  { id: "not-found", one: "Not in Azure", many: "Not in Azure" },
  { id: "conflict", one: "Conflict", many: "Conflicts" },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Everything a row says, for the filter box.
const textOf = (d: Difference) =>
  [d.cidr, d.reason, d.block?.name, ...(d.found ?? []).flatMap((n) => [n.name, n.description])].join(" ").toLowerCase();

// The names found at a row's address, each once: for example "default, vnet-sandbox and 3 more".
function namesOf(d: Difference) {
  const names = [...new Set((d.found ?? []).map((n) => n.name))];
  return names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ");
}

// What Reconcile does with a row, and the detail under it.
function plan(d: Difference): [string, string] {
  if (d.change?.action === "add-block") return ["Add to IPAM", `As used${d.change.block.site ? `, site ${d.change.block.site}` : ""}`];
  if (d.change) return ["Update IPAM", d.reason];
  return ["Needs a person", d.reason];
}

export function ReconcilePage() {
  const [source, setSource] = useState<Source>("azure");
  const [data, setData] = useState<Comparison | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [shown, setShown] = useState<Kind | "all">("all");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Reads the last scan's comparison. A fresh comparison starts a fresh selection.
  async function load(read: () => Promise<Comparison>) {
    try {
      setData(await read());
      setProblem(null);
      setPicked([]);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    load(() => readComparison("azure"));
  }, []);

  async function scan() {
    setScanning(true);
    await load(() => scanNow("azure"));
    setScanning(false);
  }

  const differences = data?.differences ?? [];
  const words = filter.trim().toLowerCase();
  const rows = differences.filter((d) => (shown === "all" || d.kind === shown) && (!words || textOf(d).includes(words)));
  const fixable = rows.filter((d) => d.change);
  const allPicked = fixable.length > 0 && fixable.every((d) => picked.includes(d.cidr));
  const chosen = differences.filter((d) => d.change && picked.includes(d.cidr)); // in address order, so VNets come before their subnets
  const adds = chosen.filter((d) => d.change?.action === "add-block").length;
  const updates = chosen.length - adds;
  const suggested = `Reconcile with Azure: ${[adds && `add ${plural(adds, "block")}`, updates && `update ${updates}`].filter(Boolean).join(", ")}`;

  const toggle = (cidr: string) => setPicked(picked.includes(cidr) ? picked.filter((c) => c !== cidr) : [...picked, cidr]);
  const toggleAll = () =>
    setPicked(allPicked ? picked.filter((c) => !fixable.some((d) => d.cidr === c)) : [...new Set([...picked, ...fixable.map((d) => d.cidr)])]);

  async function commit(message: string) {
    const changes = chosen.flatMap((d) => (d.change ? [d.change] : []));
    await commitChanges(message, changes);
    setReviewing(false);
    setToast(`Committed ${plural(changes.length, "change")}: ${message}`);
    loadBlocks();
    await load(() => readComparison("azure"));
  }

  const scanButton = source === "azure" && (
    <Button kind="primary" onClick={scan} disabled={scanning}>
      <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
      {scanning ? "Scanning Azure…" : "Scan Azure"}
    </Button>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Reconcile"
        lead="Compare what is live in production with IPAM. Scanning only reads; Reconcile saves the fixes you pick as a commit."
        actions={scanButton}
      />

      <Tabs group="reconcile-source" tabs={[{ id: "azure", label: "Azure" }, { id: "on-prem", label: "On-prem" }]} active={source} onChange={setSource} />

      {source === "on-prem" && (
        <Panel title="On-prem">
          <p className={styles.note}>
            On-prem reconciliation comes next. It needs Python on this laptop, the device inventory CSV, and read-only
            logins saved in Windows Credential Manager.
          </p>
        </Panel>
      )}

      {source === "azure" && (
        <>
          <p className={styles.status}>
            {data?.scannedAt
              ? `Last scan ${new Date(data.scannedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}: ${plural(data.found, "range")} found in Azure, ${data.matches} match IPAM.`
              : "Not scanned yet. Scanning reads every VNet and subnet your az login can see, and changes nothing."}
          </p>
          {problem && <p className={styles.problem} role="alert">{problem}</p>}

          {data?.scannedAt && (
            <Panel
              title="Differences"
              aside={
                <Button kind="primary" disabled={chosen.length === 0} onClick={() => setReviewing(true)}>
                  Reconcile {chosen.length > 0 ? `${chosen.length} selected` : "selected"}
                </Button>
              }
            >
              <div className={styles.filters}>
                <button type="button" className={styles.chip} aria-pressed={shown === "all"} onClick={() => setShown("all")}>
                  All <span className={styles.chipCount}>{differences.length}</span>
                </button>
                {KINDS.map((k) => (
                  <button key={k.id} type="button" className={styles.chip} aria-pressed={shown === k.id} onClick={() => setShown(k.id)}>
                    {k.many} <span className={styles.chipCount}>{differences.filter((d) => d.kind === k.id).length}</span>
                  </button>
                ))}
                <input className={`${form.input} ${styles.search}`} value={filter} onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter by CIDR, name or subscription" aria-label="Filter differences" />
              </div>

              {data.found === 0 && <p className={styles.note}>The last scan found nothing in Azure. Check that your az login can see your subscriptions.</p>}
              {data.found > 0 && differences.length === 0 && <p className={styles.note}>Azure and IPAM agree: all {plural(data.matches, "range")} match.</p>}
              {differences.length > 0 && rows.length === 0 && <p className={styles.note}>No differences match the filter.</p>}

              {rows.length > 0 && (
                <div className={styles.scroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th className={styles.pick}>
                          <input type="checkbox" checked={allPicked} disabled={fixable.length === 0} onChange={toggleAll}
                            aria-label="Select every difference Reconcile can fix" />
                        </th>
                        <th className={styles.cidrColumn}>CIDR</th>
                        <th>In Azure</th>
                        <th className={styles.ipamColumn}>In IPAM</th>
                        <th>Reconcile</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((d) => {
                        const [action, detail] = plan(d);
                        const kind = KINDS.find((k) => k.id === d.kind);
                        return (
                          <tr key={d.cidr} className={picked.includes(d.cidr) ? styles.picked : undefined}>
                            <td className={styles.pick}>
                              {d.change && (
                                <input type="checkbox" checked={picked.includes(d.cidr)} onChange={() => toggle(d.cidr)} aria-label={`Select ${d.cidr}`} />
                              )}
                            </td>
                            <td>
                              <div className="addr">{d.cidr}</div>
                              <span className={`${styles.kind} ${styles[d.kind]}`}>{kind?.one}</span>
                            </td>
                            <td>
                              {d.found?.length ? (
                                <>
                                  <div>{namesOf(d)}</div>
                                  <div className={styles.detail}>{d.found[0].description}</div>
                                </>
                              ) : (
                                <span className={styles.muted}>Not found</span>
                              )}
                            </td>
                            <td>
                              {d.block ? (
                                <>
                                  <div>{d.block.name}</div>
                                  <div className={styles.detail}>{d.block.state === "used" ? "Used" : "Reserved"}{d.block.site ? `, ${d.block.site}` : ""}</div>
                                </>
                              ) : (
                                <span className={styles.muted}>Not in IPAM</span>
                              )}
                            </td>
                            <td>
                              <div className={d.change ? undefined : styles.muted}>{action}</div>
                              <div className={styles.detail}>{detail}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
        </>
      )}

      <CommitDialog
        isOpen={reviewing}
        pending={chosen.flatMap((d) => (d.change ? [d.change] : []))}
        suggested={suggested}
        onClose={() => setReviewing(false)}
        onCommit={commit}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
