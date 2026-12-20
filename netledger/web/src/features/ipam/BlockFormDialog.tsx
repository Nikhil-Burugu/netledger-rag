// The form for adding a block by hand or editing one: its CIDR (when adding), name, site,
// where it lives and the other details. Saving puts it in your pending changes, not on the server.
// "New type…" in the VLAN type list lets you type a new type, such as Printer or IoT.
import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import form from "../../components/Form.module.css";
import { contains, parseAddress, parseCidr } from "./cidr";
import type { BlockFields, Site } from "./types";

type Props = {
  isOpen: boolean;
  mode: "add" | "edit";
  initial: BlockFields;
  sites: Site[];
  vlanTypes: string[];
  onClose: () => void;
  onSave: (fields: BlockFields) => string | null; // returns a problem to show, or null when saved
};

const NEW_TYPE = "(new)"; // the "New type…" choice in the VLAN type list

// Checks what can be checked here. The server checks everything again when you commit.
function problemWith(f: BlockFields): string | null {
  let range;
  try {
    range = parseCidr(f.cidr);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  if (!f.name.trim()) return "Give the block a name.";
  if (f.vlan !== null && (f.vlan < 1 || f.vlan > 4094)) return "The VLAN must be between 1 and 4094.";
  if (f.vlanType && f.vlan === null) return `Give the ${f.vlanType} VLAN a number, or set its type to Not set.`;
  if (f.gateway) {
    try {
      const { value, v6 } = parseAddress(f.gateway);
      if (!contains(range, { start: value, size: 1n, v6 })) return `The gateway ${f.gateway} is not inside ${f.cidr}.`;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }
  return null;
}

export function BlockFormDialog({ isOpen, mode, initial, sites, vlanTypes, onClose, onSave }: Props) {
  const [f, setF] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [typingType, setTypingType] = useState(false); // typing a new VLAN type instead of picking one

  useEffect(() => {
    if (isOpen) {
      setF(initial);
      setProblem(null);
      setTypingType(false);
    }
  }, [isOpen, initial]);

  const set = <K extends keyof BlockFields>(key: K, value: BlockFields[K]) => setF((old) => ({ ...old, [key]: value }));

  function save() {
    const cleaned = {
      ...f, name: f.name.trim(), owner: f.owner.trim(), description: f.description.trim(),
      gateway: f.gateway?.trim() || null, vlanType: f.vlanType?.trim() || null,
    };
    const found = problemWith(cleaned) ?? onSave(cleaned);
    if (found) setProblem(found);
    else onClose();
  }

  return (
    <Dialog isOpen={isOpen} title={mode === "add" ? "Add a block" : `Edit ${initial.cidr}`} onClose={onClose} width={560}>
      <form className={form.form} onSubmit={(e) => { e.preventDefault(); save(); }}>
        {mode === "add" && (
          <label className={form.field} htmlFor="block-cidr">
            <span className="label">CIDR</span>
            <input id="block-cidr" className={`${form.input} ${form.mono}`} placeholder="For example: 10.40.0.0/16"
              value={f.cidr} onChange={(e) => set("cidr", e.target.value)} />
            <span className={form.hint}>It lands under the smallest block that holds it. Blocks that fit inside it move under it.</span>
          </label>
        )}

        <label className={form.field} htmlFor="block-name">
          <span className="label">Name</span>
          <input id="block-name" className={form.input} value={f.name} onChange={(e) => set("name", e.target.value)} />
        </label>

        <div className={form.grid}>
          <label className={form.field} htmlFor="block-site">
            <span className="label">Site</span>
            <select id="block-site" className={form.input} value={f.site ?? ""} onChange={(e) => set("site", e.target.value || null)}>
              <option value="">No site</option>
              {sites.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </label>
          <label className={form.field} htmlFor="block-where">
            <span className="label">Where</span>
            <select id="block-where" className={form.input} value={f.location ?? ""}
              onChange={(e) => set("location", (e.target.value || null) as BlockFields["location"])}>
              <option value="">Not set</option>
              <option value="on-prem">On-prem</option>
              <option value="azure">Azure</option>
            </select>
          </label>
          <label className={form.field} htmlFor="block-state">
            <span className="label">State</span>
            <select id="block-state" className={form.input} value={f.state} onChange={(e) => set("state", e.target.value as BlockFields["state"])}>
              <option value="used">Used</option>
              <option value="reserved">Reserved (held for later)</option>
            </select>
          </label>
          <label className={form.field} htmlFor="block-owner">
            <span className="label">Owner team</span>
            <input id="block-owner" className={form.input} value={f.owner} onChange={(e) => set("owner", e.target.value)} />
          </label>
          <label className={form.field} htmlFor="block-visibility">
            <span className="label">Private or public</span>
            <select id="block-visibility" className={form.input} value={f.visibility}
              onChange={(e) => set("visibility", e.target.value as BlockFields["visibility"])}>
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </label>
          <label className={form.field} htmlFor="block-usage">
            <span className="label">Internal or external</span>
            <select id="block-usage" className={form.input} value={f.usage} onChange={(e) => set("usage", e.target.value as BlockFields["usage"])}>
              <option value="internal">Internal</option>
              <option value="external">External</option>
            </select>
          </label>
          <label className={form.field} htmlFor="block-vlan">
            <span className="label">VLAN</span>
            <input id="block-vlan" className={form.input} type="number" min={1} max={4094} value={f.vlan ?? ""}
              onChange={(e) => set("vlan", e.target.value ? Number(e.target.value) : null)} />
          </label>
          <div className={form.field}>
            <label className="label" htmlFor="block-vlan-type">VLAN type</label>
            <select id="block-vlan-type" className={form.input} value={typingType ? NEW_TYPE : f.vlanType ?? ""}
              onChange={(e) => {
                setTypingType(e.target.value === NEW_TYPE);
                set("vlanType", e.target.value === NEW_TYPE ? "" : e.target.value || null);
              }}>
              <option value="">Not set</option>
              {vlanTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value={NEW_TYPE}>New type…</option>
            </select>
            {typingType && (
              <>
                <input className={form.input} aria-label="New VLAN type" placeholder="For example: IoT" maxLength={40} autoFocus
                  value={f.vlanType ?? ""} onChange={(e) => set("vlanType", e.target.value)} />
                <span className={form.hint}>A new VLAN type, saved when you commit.</span>
              </>
            )}
          </div>
          <label className={form.field} htmlFor="block-gateway">
            <span className="label">Gateway</span>
            <input id="block-gateway" className={`${form.input} ${form.mono}`} placeholder="For example: 10.40.0.1"
              value={f.gateway ?? ""} onChange={(e) => set("gateway", e.target.value || null)} />
          </label>
        </div>

        <label className={form.field} htmlFor="block-description">
          <span className="label">Description</span>
          <input id="block-description" className={form.input} value={f.description} onChange={(e) => set("description", e.target.value)} />
        </label>

        {problem && <p className={form.error} role="alert">{problem}</p>}

        <div className={form.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit">{mode === "add" ? "Add to pending" : "Save to pending"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
