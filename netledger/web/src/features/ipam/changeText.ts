// Short plain-English descriptions of changes, for the commit dialog and the commit log.
import type { Change, ChangeRecord } from "./types";

export type ChangeLine = { verb: string; subject: string; detail: string; fields?: string[] };

const FIELD_NAMES: Record<string, string> = {
  name: "Name", state: "State", site: "Site", location: "Where", visibility: "Private or public",
  usage: "Internal or external", owner: "Owner", vlan: "VLAN", vlanType: "VLAN type", gateway: "Gateway", description: "Description",
};

const show = (value: unknown) => (value === null || value === undefined || value === "" ? "nothing" : String(value));

// A pending change, before it is committed. A removal says how many blocks inside go with it.
export function describePending(change: Change, nameOf: (cidr: string) => string, insideOf: (cidr: string) => number): ChangeLine {
  switch (change.action) {
    case "add-block":
      return { verb: "Add", subject: change.block.cidr, detail: change.block.name };
    case "change-block":
      return { verb: "Edit", subject: change.cidr, detail: change.block.name };
    case "remove-block": {
      const inside = insideOf(change.cidr);
      const name = nameOf(change.cidr);
      return { verb: "Remove", subject: change.cidr, detail: inside ? `${name}, and the ${inside} ${inside === 1 ? "block" : "blocks"} inside it` : name };
    }
    case "add-vlan-type":
      return { verb: "Add VLAN type", subject: change.vlanType, detail: "" };
  }
}

// A saved change from the commit log. Edits list each field that changed.
export function describeRecord(record: ChangeRecord): ChangeLine {
  const before = record.before ?? {};
  const after = record.after ?? {};
  switch (record.action) {
    case "add-block":
      return { verb: "Added", subject: record.subject, detail: show(after.name) };
    case "remove-block":
      return { verb: "Removed", subject: record.subject, detail: show(before.name) };
    case "add-site":
      return { verb: "Added site", subject: record.subject, detail: show(after.kind) };
    case "add-vlan-type":
      return { verb: "Added VLAN type", subject: record.subject, detail: "" };
    case "change-block": {
      const fields = Object.keys(FIELD_NAMES)
        .filter((key) => show(before[key]) !== show(after[key]))
        .map((key) => `${FIELD_NAMES[key]}: ${show(before[key])} to ${show(after[key])}`);
      return { verb: "Edited", subject: record.subject, detail: show(after.name), fields };
    }
    default:
      return { verb: record.action, subject: record.subject, detail: "" };
  }
}
