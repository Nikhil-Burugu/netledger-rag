import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Link } from "react-router";
import { getJSON, postJSON } from "../../api/client";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import form from "../../components/Form.module.css";
import { parseCidr, parseAddress, contains } from "../ipam/cidr";
import s from "./Knowledge.module.css";

const base = "/api/intelligence/";
type Node = { id: string; name: string; kind: string; text: string; origin?: string; label?: string };
type Edge = { from: string; to: string; rel: string; id: string };
type Graph = { nodes: Node[]; edges: Edge[]; revision: string };
type Job = { id: number; commit_id?: number; reason:string; state:string; attempts:number; error?:string; created_at:string; finished_at?:string };
type Sync = {
  profile: string; blocks: number; stale: boolean; failed: number; outstanding: number; events: Job[];
  live?: { version: number; revision: string; published_at: string;
    metrics: { blocks:number; nodes:number; links:number; vectors:number; embedded:number; seconds:number } };
};

export function useSync() {
  const [sync, set] = useState<Sync>();
  const [offline, error] = useState(false);
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    async function refresh() {
      try {
        const state = await getJSON<Sync>(base+"sync");
        if (!stopped) { set(state); error(false); }
      } catch { if (!stopped) error(true); }
      if (!stopped) timer = window.setTimeout(refresh, 3000);
    }
    void refresh();
    return () => { stopped=true; window.clearTimeout(timer); };
  }, []);
  return {sync, offline};
}

export function Freshness({sync, offline}: ReturnType<typeof useSync>) {
  const label = offline ? "Status unavailable" : !sync ? "Checking…" : sync.failed ? "Sync failed" :
    sync.stale ? "Sync pending" : "Synchronized";
  return <Link className={s.fresh} to="?view=sync">
    <span className={offline || sync?.stale ? s.pending : s.ok}>{label}</span>
    {sync?.live && <span>v{sync.live.version} · {new Date(sync.live.published_at).toLocaleTimeString()}</span>}
  </Link>;
}

export function SyncView({sync}: {sync?: Sync}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  async function run(op: string) {
    setBusy(true); setConfirm(false);
    try {
      const r = await postJSON<{queued: number}>(base+"sync/"+op,{});
      setMessage(r.queued ? "Queued. Follow the event below." : "No additional work to queue.");
    } catch { setMessage("The worker could not be reached. Try again."); }
    finally {setBusy(false);}
  }
  if (!sync) return <p>Waiting for synchronization status…</p>;
  const live = sync.live;
  const metrics = live?.metrics;
  const cloud = sync.profile === "cloud";
  const tiles = [
    ["IPAM blocks", sync.blocks, "PostgreSQL"],
    ["Published blocks", metrics?.blocks, metrics ? metrics.nodes+" nodes · "+metrics.links+" links" : "Neo4j"],
    ["Vectors", metrics?.vectors, cloud ? "Pinecone · cloud" : "Lexical · local"],
    ["Outstanding", sync.outstanding, sync.failed+" failed"],
  ];
  return <>
    <div className={s.stats}>{tiles.map(([k,v,detail])=><div key={k}>
      <span className="label">{k}</span><strong>{v ?? "—"}</strong><span className="muted">{detail}</span>
    </div>)}</div>
    <Panel title="Publication" aside={<span className="label">{sync.profile}</span>}>
      <p>{live ? "Verified version "+live.version+" · "+new Date(live.published_at).toLocaleString()+
        " · "+live.metrics.seconds+" s processing · "+live.metrics.embedded+" new embeddings" : "The first publication is pending."}</p>
      <p className="muted">Reconcile checks the current data. Rebuild writes a fresh copy from the committed IPAM records. Both can use cloud credits.</p>
      <div className={s.actions}>
        <Button onClick={()=>run("reconcile")} disabled={busy}><RefreshCw size={14}/>Reconcile now</Button>
        <Button onClick={()=>run("retry")} disabled={busy||(!sync.failed && !sync.events.some(e=>["failed","retrying"].includes(e.state)))}>Retry</Button>
        <Button onClick={()=>setConfirm(true)} disabled={busy || confirm}>Rebuild</Button>
      </div>
      {confirm && <div className={s.actions}>Refresh the inactive copy and publish after verification?
        <Button kind="primary" onClick={()=>run("rebuild")}>Confirm rebuild</Button>
        <Button onClick={()=>setConfirm(false)}>Cancel</Button></div>}
      {message && <p role="status">{message}</p>}
    </Panel>
    <Panel title="Recent events" aside={<span className="label">Auto refresh · 3s</span>}>
      {sync.events.map(e=><div className={s.job} key={e.id}>
        <span className="addr">#{e.id}</span><span>{e.commit_id ? "Commit "+e.commit_id : e.reason}</span>
        <span className={e.state==="synchronized"?s.ok:s.pending}>{e.state}</span>
        <span>{e.attempts} {e.attempts===1?"attempt":"attempts"}</span><time>{new Date(e.created_at).toLocaleString()}</time>
        {e.error && <span className={s.issue}>{e.error}</span>}
      </div>)}
    </Panel>
  </>;
}

export function GraphView({revision}:{revision?:string}) {
  const [graph,setGraph]=useState<Graph>();
  const [error,setError]=useState(false);
  const [selected,select]=useState("src");
  const [query,search]=useState("");
  useEffect(()=>{
    let active=true;
    getJSON<Graph>(base+"graph").then(g=>{if(active){ setGraph(g); setError(false); }}).catch(()=>{if(active)setError(true);});
    return ()=>{ active=false; };
  },[revision]);
  if(error)return <p role="alert">Graph unavailable. Check the Synchronization tab.</p>;
  if(!graph)return <p>Loading graph…</p>;
  const index=new Map(graph.nodes.map(n=>[n.id,n]));
  const node=index.get(selected) ?? graph.nodes[0];
  const text=query.trim().toLowerCase();
  let matches=graph.nodes.filter(n=>(n.name+" "+n.kind+" "+(n.label??"")+" "+n.id).toLowerCase().includes(text));
  try {
    const address=parseAddress(text);
    matches=graph.nodes.filter(n=>n.kind==="Block" && contains(parseCidr(n.name),{start:address.value,size:1n,v6:address.v6}))
      .sort((a,b)=>Number(b.name.split("/")[1])-Number(a.name.split("/")[1]));
  } catch { /* Entity name or partial CIDR. */ }
  const related=graph.edges.filter(e=>e.from===node.id||e.to===node.id);
  function jump(id:string){select(id);search("");}
  return <Panel title="Explore relationships" aside={<span className="label">{graph.nodes.length} nodes</span>}>
    <input type="search" className={form.input} placeholder="Find an IP, subnet, site, device or owner" aria-label="Find graph node"
      value={query} onChange={e=>search(e.target.value)}/>
    {text && <div className={s.results}>
      {matches.length===0 && <p>No match in this version.</p>}
      {matches.slice(0,10).map(n=><button key={n.id} onClick={()=>jump(n.id)}>{n.name} · {n.label || n.kind}</button>)}
      {matches.length>10 && <span>Showing the first 10 of {matches.length}. Refine your search.</span>}
    </div>}
    <div className={s.map}>
      <div className={s.focus}><span className="label">{node.kind} · {node.origin}</span>
        <h2>{node.name}</h2><p>{node.text}</p>
        {node.kind==="Block" && <Link to={"/ipam/lookup?q="+encodeURIComponent(node.name)}>Open IPAM Lookup</Link>}
      </div>
      <div className={s.related}>
        {related.length===0 && <p>No recorded links.</p>}
        {related.map(e=>{
          const outgoing=e.from===node.id;
          const dest=index.get(outgoing?e.to:e.from)!;
          return <button key={e.id} onClick={()=>jump(dest.id)}>
            <span className="label"><ArrowRight size={15} style={{transform:outgoing?"":"rotate(180deg)"}}/>
              <span className="sr-only">{outgoing?"outgoing":"incoming"}</span>{e.rel.replaceAll("_"," ")}</span>
            <span>{dest.name}<small>{dest.label || dest.kind}</small></span>
          </button>;
        })}
      </div>
    </div>
  </Panel>;
}
