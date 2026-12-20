// The Lookup screen: the same search as Ctrl+K on a full page, with two optional filters that work
// together: a site, and a VLAN type (Data, Voice, Printer and so on). Pick a site to list its blocks, add
// a VLAN type to keep only those VLANs, or pick just a VLAN type to see those blocks across every site.
// Click a block to open it on the Blocks screen.
import { Search } from "lucide-react";
import { motion } from "motion/react";
import { useNavigate, useSearchParams } from "react-router";
import form from "../../components/Form.module.css";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { StateLabel } from "../../components/StateLabel";
import { duration, ease, stagger } from "../../styles/motion";
import { allVLANTypes, revealBlock, useBlocks, type ViewBlock } from "../ipam/blocksStore";
import { lookupIn } from "./lookup";
import styles from "./LookupPage.module.css";

// What to say when nothing is found, for example "No voice VLAN blocks at Branch South."
function nothingFound(query: string, site: string, vlanType: string) {
  const scope = `${vlanType ? `${vlanType} VLAN blocks` : "blocks"}${site ? ` at ${site}` : ""}`;
  if (!query) return `No ${scope}.`;
  if (!site && !vlanType) return `Nothing matches "${query}". Try an IP such as 172.20.4.37, or a site name.`;
  return `Nothing matches "${query}" among the ${scope}.`;
}

export function LookupPage() {
  const blocks = useBlocks();
  const navigate = useNavigate();

  // The search is kept in the web address, so Back from the Blocks screen brings it back.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const site = params.get("site") ?? "";
  const vlanType = params.get("vlan") ?? "";

  // Changes one part of the search and keeps the rest. Empty parts are left out of the address.
  function change(key: "q" | "site" | "vlan", value: string) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  }

  const { rows, isPath } = lookupIn(query, site, vlanType);
  const nothingAsked = !query.trim() && !site && !vlanType;

  function open(block: ViewBlock) {
    revealBlock(block.cidr);
    navigate("/ipam/blocks");
  }

  return (
    <div className={styles.page}>
      <PageHeader title="Lookup" lead="Search for an IP, CIDR, name or VLAN number. Pick a site, a VLAN type or both to narrow it down." />

      <div className={styles.search}>
        <label className={styles.box}>
          <Search size={18} strokeWidth={1.75} aria-hidden="true" />
          <input
            className={styles.input}
            value={query}
            onChange={(e) => change("q", e.target.value)}
            placeholder="Type an IP, CIDR, site, name or VLAN"
            aria-label="Search"
            spellCheck={false}
            autoComplete="off"
            autoFocus
          />
        </label>
        <label className={`${form.field} ${styles.site}`}>
          <span className="label">Site</span>
          <select className={form.input} value={site} onChange={(e) => change("site", e.target.value)}>
            <option value="">All sites</option>
            {blocks.sites.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
        </label>
        <label className={`${form.field} ${styles.type}`}>
          <span className="label">VLAN type</span>
          <select className={form.input} value={vlanType} onChange={(e) => change("vlan", e.target.value)}>
            <option value="">Any</option>
            {allVLANTypes().map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>

      <Panel title="Results" aside={rows.length > 0 && <span className={styles.count}>{rows.length} {rows.length === 1 ? "block" : "blocks"}</span>}>
        {blocks.status === "loading" && <p className={styles.message}>Loading blocks…</p>}
        {blocks.status === "error" && <p className={styles.problem}>{blocks.error}</p>}
        {blocks.status === "ready" && nothingAsked && (
          <p className={styles.message}>Type an IP, CIDR, site, name or VLAN number, or pick a site or VLAN type.</p>
        )}
        {blocks.status === "ready" && !nothingAsked && rows.length === 0 && (
          <p className={styles.message}>{nothingFound(query.trim(), site, vlanType)}</p>
        )}

        {rows.length > 0 && (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>CIDR</th>
                  <th>Name</th>
                  <th>Site</th>
                  <th>VLAN</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b, i) => (
                  <motion.tr
                    key={b.cidr}
                    onClick={() => open(b)}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: duration.base, ease, delay: Math.min(i, 12) * stagger.rows }}
                  >
                    {/* An address lookup shows the chain of blocks that hold it, stepping in one level per row */}
                    <td style={isPath ? { paddingLeft: 12 + i * 16 } : undefined}>
                      <button type="button" className={`addr ${styles.open}`}>{b.cidr}</button>
                    </td>
                    <td>{b.name}</td>
                    <td className={styles.muted}>{b.site}</td>
                    <td>
                      {b.vlan} {b.vlanType && <span className={styles.muted}>{b.vlanType}</span>}
                    </td>
                    <td>
                      <StateLabel state={b.pending === "remove" ? "removing" : b.pending ? "pending" : b.state} />
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
