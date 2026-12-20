import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Boxes, Cloud, Database, Network, Router, Shield, Sparkles, Workflow } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { Freshness, GraphView, SyncView, useSync } from "./Knowledge";
import knowledge from "./Knowledge.module.css";
import { getJSON, postJSON } from "../../api/client";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import styles from "./IntelligencePage.module.css";

type Scenario = { label: string; question: string; goal: string };
type RecordNode = { recorded?: string; origin?: string; id: string; name: string; kind: string; text: string };
type Health = { profile: "cloud" | "local"; graph: string; vectors: string; langfuse: boolean };
type Result = {
  revision?: string;
  question: string; answer_source: string; answer?: string; warning?: string;
  investigation: {
    findings: string[]; evidence: RecordNode[]; documented_path: RecordNode[];
    checks: string[]; hypotheses: { hypothesis: string; evidence: string[] }[];
    retrieval?: { tools: string[]; graph: string[]; vector: string[]; added: string[] };
  };
};
const examples = [
  ["HTTPS failure", "Why can 172.20.4.37 not reach 10.80.6.20 over HTTPS?"],
  ["Firewall checks", "What should I verify before blaming the firewall for a failed secure web connection?"],
  ["Ownership", "Who owns 172.20.4.37 and which site uses it?"],
  ["Drift", "What discrepancy did the Azure scan report?"],
  ["Changes", "What changed for 10.80.6.0/24?"],
  ["Path", "What is the documented path from BR-RTR-01 to billing-vnet?"],
  ["Runbooks", "Which checks help investigate HTTPS failure?"],
];
const api = "/api/intelligence/";

function Path({ nodes }: { nodes: RecordNode[] }) {
  return <Panel title="Documented path" aside={<span className={styles.warn}>Live status unknown</span>}>
    <ol className={styles.path}>
      {nodes.map((n, i) => {
        const Icon = n.kind === "Block" ? Boxes : n.kind === "VNet" ? Cloud :
          n.id === "fw" ? Shield : n.kind === "Device" ? Router : Network;
        return <li key={n.id}>
          <span className={styles.glyph}><Icon size={19} aria-hidden="true" /></span>
          <span className="addr">{n.name}</span>
          <span className="label">{n.kind} [{n.id}]</span>
          {i < nodes.length - 1 && <ArrowRight className={styles.arrow} size={15} aria-hidden="true" />}
        </li>;
      })}
    </ol>
  </Panel>;
}

function Evidence({ data, health }: { data: Result; health?: Health }) {
  const r = data.investigation;
  const retrieval = r.retrieval;
  const docs = r.evidence.filter(n => n.kind === "Document");
  const idList = (ids: string[]) => ids.length ? ids.map(id => "[" + id + "]").join(" ") : "None";
  return <>
    {r.documented_path.length > 0 && <Path nodes={r.documented_path} />}
    <div className={styles.columns}>
      <div className={styles.stack}>
        {data.answer && <Panel title={data.answer_source === "OpenRouter" ? "Generated explanation" : "Recorded answer"}
          aside={<span className="label">{data.answer_source}</span>}>
          {data.warning && <p className={styles.warn}>{data.warning}</p>}
          <p className={styles.prose}>{data.answer}</p>
        </Panel>}
        <Panel title="Recorded findings" aside={<Database size={17} aria-hidden="true" />}>
          {r.findings.length > 0 ? <ul className={styles.facts}>
            {r.findings.map((s,i) => <li key={i}>{s.startsWith("Documented path ") ? "The recorded route is shown above." : s}</li>)}
          </ul> : <p className="muted">{r.evidence.length ? "See the matched records." : "No direct match in the synthetic snapshot."}</p>}
          {r.evidence.some(n => n.kind === "Block") && <div className={styles.links}>
            {r.evidence.filter(n => n.kind === "Block").map(n =>
              <Link key={n.id} to={"/ipam/lookup?q=" + encodeURIComponent(n.name)}>Look up {n.name} <ArrowRight size={13} aria-hidden="true" /></Link>)}
          </div>}
          {r.documented_path.length > 0 && <p className={styles.warn}>The snapshot has no live route, policy verdict or flow log for this connection.</p>}
        </Panel>
        {retrieval && <Panel title="What retrieval added">
          <p>{retrieval.added.length
            ? "Additional records in the answer context " + idList(retrieval.added)
            : "No additional records. The direct tools supplied all the evidence in this answer."}</p>
          <dl className={styles.ranks}>
            <dt>Direct tools</dt><dd>{idList(retrieval.tools)}</dd>
            <dt>Graph matches</dt><dd>{idList(retrieval.graph)}</dd>
            <dt>{health?.vectors ?? "Vector"} matches</dt><dd>{idList(retrieval.vector)}</dd>
          </dl>
          <p className="muted">Only records in Source evidence can be cited. Search results may overlap or fall outside the top five.</p>
        </Panel>}
      </div>
      <div className={styles.stack}>
        {(r.checks.length > 0 || docs.length > 0) && <Panel title={r.checks.length ? "Verification checks" : "Retrieved guidance"} aside={<BookOpen size={18} aria-hidden="true"/>}>
          <ol className={styles.checks}>{r.checks.map((c,i) => <li key={i}>{c}</li>)}</ol>
          {r.hypotheses.map((h,i) => <div key={i} className={styles.hypothesis}>
            <div className="label">Unverified hypothesis</div><p>{h.hypothesis}</p>
          </div>)}
          {docs.map(doc => <details key={doc.id} open={!r.checks.length}><summary>[{doc.id}] {doc.name}</summary><p>{doc.text}</p></details>)}
          {!r.documented_path.length && <p className={styles.warn}>General guidance only. No endpoint path was established for this question.</p>}
        </Panel>}
      </div>
    </div>
    <Panel title="Source evidence" aside={<span className="label">{r.evidence.length} records</span>}>
        <div className={styles.sources}>
          {r.evidence.length === 0 && <p className="muted">No records available for this question.</p>}
          {r.evidence.map(n => <details key={n.id}>
            <summary><span className="addr">[{n.id}]</span> {n.name}</summary>
            <p className="muted">{n.origin} {n.recorded && "· " + new Date(n.recorded).toLocaleString()}</p>
            <p>{n.text}</p>
          </details>)}
        </div>
    </Panel>
  </>;
}

export function IntelligencePage() {
  const [params] = useSearchParams();
  const view = params.get("view") || "investigate";
  const state = useSync();
  const revision = state.sync?.live?.revision;
  const [health, setHealth] = useState<Health>();
  const [question, setQuestion] = useState(examples[0][1]);
  const [cases, setCases] = useState<Scenario[]>([]);
  const selected = cases.find(c => c.question === question);
  const [result, setResult] = useState<Result>();
  const [pending, setPending] = useState("inspect");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getJSON<Scenario[]>(api + "scenarios").then(rows => { if (active) setCases(rows); })
      .catch(() => { if (active) setCases([]); });
    // Opening the tab only reads the cached demo snapshot. Generation requires a click.
    Promise.all([getJSON<Health>(api + "health"), postJSON<Result>(api + "inspect", { question: examples[0][1] })])
      .then(([status, initial]) => { if (active) { setHealth(status); setResult(initial); } })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setPending(""); });
    return () => { active = false; };
  }, []);
  function edit(text: string) {
    setQuestion(text);
    setResult(undefined);
    setError("");
  }
  async function run(action: "inspect" | "investigate") {
    if (pending || !question.trim()) return;
    setError("");
    setPending(action);
    try {
      const status = health ?? await getJSON<Health>(api + "health");
      setHealth(status);
      setResult(await postJSON<Result>(api + action, {question: question.trim()}));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setPending("");
    }
  }
  const busy = Boolean(pending);
  return <div className={styles.page}>
    <PageHeader title="NetLedger Intelligence"
      lead="Compare recorded network facts with a cited explanation."
      actions={<div className={styles.status}><Workflow size={16} aria-hidden="true"/>
        {health ? health.graph + " · " + (health.langfuse ? "Tracing on" : "Tracing off") : "Synthetic demo"}</div>} />
    <nav className={knowledge.nav} aria-label="Intelligence views">
      {[["investigate","Investigate"],["graph","Knowledge Graph"],["sync","Synchronization"]].map(([id,label]) =>
        <Link key={id} to={"?view="+id} aria-current={view===id?"page":undefined}>{label}</Link>)}
    </nav>
    <Freshness {...state}/>
    {state.offline && <p className={styles.warn} role="status">Could not check freshness. The displayed results may be out of date.</p>}
    {state.sync?.stale && <p className={styles.warn} role="status">Changes are pending. Results reflect the last verified version.</p>}
    {view==="graph" ? <GraphView revision={revision}/> : view==="sync" ? <SyncView sync={state.sync}/> : <>
    <section className={styles.composer} aria-label="Investigation">
      <div className={styles.examples}>
        {examples.map(([label, text]) => <button type="button" key={label} disabled={busy}
          aria-pressed={question === text} onClick={() => edit(text)}>{label}</button>)}
      </div>
      {cases.length > 0 && <div className={styles.examples}>
        <select aria-label="Demo scenarios" disabled={busy} value={selected?.question ?? ""}
          onChange={e=>edit(e.target.value)}>
          <option value="" disabled>Choose from {cases.length} more demos</option>
          {cases.map(c=><option key={c.label} value={c.question}>{c.label}</option>)}
        </select>
        <span className="muted">{selected?.goal}</span>
      </div>}
      <textarea rows={2} maxLength={2000} aria-label="Investigation question" value={question} disabled={busy}
        onChange={e => edit(e.target.value)} spellCheck={false}/>
      <div className={styles.actions}>
        <p className="muted">Synthetic snapshot · Each question runs independently.<br/>
          {health?.profile === "cloud" ? "Only generation sends this question to cloud services." : "Inspect records without a model call."}
        </p>
        <Button disabled={busy || !question.trim()} onClick={() => run("inspect")}>
          <Database size={15} aria-hidden="true"/>{pending === "inspect" ? "Inspecting…" : "Inspect records"}
        </Button>
        <Button kind="primary" disabled={busy || !question.trim()} onClick={() => run("investigate")}>
          <Sparkles size={15} aria-hidden="true"/>{pending === "investigate" ? "Retrieving…" : health?.profile === "local" ? "Combine evidence" : "Generate explanation"}
        </Button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
    <div className={styles.stack} aria-live="polite" aria-busy={busy}>
      {result?.revision && revision && result.revision!==revision && <p className={styles.warn}>A newer version is available. Run this question again to refresh the answer.</p>}
      {result && <Evidence key={result.question} data={result} health={health}/>}
    </div>
    </>}
  </div>;
}
