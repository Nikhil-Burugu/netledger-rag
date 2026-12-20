"""Build the Week 2 graph from one transactionally consistent IPAM view."""
import hashlib
from collections import defaultdict

from .engine import Snapshot

ALIASES = {"172.20.4.0/24": "src", "10.80.6.0/24": "dst",
           "172.20.0.0/16": "root", "10.80.0.0/16": "wan"}
SITE_NAMES = {"Branch North": "branch", "Azure East": "azure"}
OWNERS = {"Branch Network Ops": "team", "Cloud Network Ops": "cloud"}


def key(kind, name):
    return kind + "-" + hashlib.sha256(name.encode()).hexdigest()[:16]


def project(sites, blocks, changes, types, overlay=None):
    """Only explicitly listed fields feed the knowledge layer. No DB credentials or author names."""
    base = Snapshot.load()
    nodes, edges = {}, {}

    def add(i, kind, name, text, **fields):
        nodes[i] = {"id": i, "kind": kind, "name": name, "text": text,
                    **{k: v for k, v in fields.items() if v is not None and v != ""}}
        return i

    def link(a, rel, b):
        if a in nodes and b in nodes:
            eid = key("e", f"{a}/{rel}/{b}")
            edges[eid] = {"id": eid, "from": a, "rel": rel, "to": b}

    for n in base.nodes.values():
        if n["kind"] not in ("Block", "Site", "Team", "Commit"):
            nodes[n["id"]] = {**n, "origin": "synthetic"}
    site_ids = {}
    for s in sites:
        name = s["name"]
        site_ids[s["id"]] = add(SITE_NAMES.get(name, f"site-{s['id']}"), "Site", name,
                                 f"{name} ({s['code'] or s['kind']})", source_id=s["id"], origin="ipam")
    for item in types:
        name = item["name"]
        add(key("type", name), "VLANType", name, f"VLAN type {name}.", origin="ipam")

    ids, by_cidr = {}, {}
    for b in blocks:
        cidr = b["cidr"]
        ids[b["id"]] = by_cidr[cidr] = ALIASES.get(cidr, f"block-{b['id']}")
    for b in blocks:
        cidr, owner, vlan = b["cidr"], b["owner"], b["vlan"]
        i, site = ids[b["id"]], site_ids.get(b["site_id"])
        details = [b["name"], cidr, b["state"], b["description"]]
        if site:
            details.append("Site " + nodes[site]["name"])
        if owner:
            details.append("Owner " + owner)
        if vlan:
            details.append(f"VLAN {vlan} {b['vlan_type'] or ''}".strip())
        if b["gateway"]:
            details.append("Gateway " + b["gateway"])
        add(i, "Block", cidr, ". ".join(filter(None, details)), source_id=b["id"],
            label=b["name"], state=b["state"], origin="ipam", vlan=vlan,
            vlan_type=b["vlan_type"], gateway=b["gateway"], owner=owner, site=b["site"])
        link(i, "IN_SITE", site)
        if owner:
            team = add(OWNERS.get(owner, key("team", owner)), "Team", owner,
                       f"{owner} is a recorded allocation owner.", origin="ipam")
            link(i, "OWNED_BY", team)
        if vlan:
            tag = add(f"vlan-{i}", "VLAN", f"VLAN {vlan}", f"VLAN {vlan} for {b['name']}.", origin="ipam")
            link(i, "HAS_VLAN", tag)
            if b["vlan_type"]:
                link(tag, "PURPOSE", key("type", b["vlan_type"]))
        if b["gateway"]:
            gateway = add(f"gw-{i}", "Gateway", b["gateway"], f"Configured gateway for {cidr}.", origin="ipam")
            link(i, "HAS_GATEWAY", gateway)

    for b in blocks:
        link(ids.get(b["parent_id"]), "CONTAINS", ids[b["id"]])
    for e in base.edges:
        if e["rel"] not in {"OWNED_BY", "IN_SITE", "CHANGED"} and not (
                e["rel"] == "CONTAINS" and e["from"] in by_cidr.values()):
            link(e["from"], e["rel"], e["to"])

    # Process source history newest first. A CIDR can be reused after deletion.
    history = defaultdict(list)
    for c in changes:
        if c["action"].endswith("-block"):
            history[c["subject"]].append(c)
        else:
            add(f"commit-{c['commit_id']}", "Commit", f"Commit {c['commit_id']}",
                c["message"], commit=c["commit_id"], recorded=c["recorded"], origin="ipam")
    for cidr, records in history.items():
        target = by_cidr.get(cidr)
        for c in records:
            before, after = c["prior"] or {}, c["current"] or {}
            if c["action"] == "remove-block" or not target:
                target = add(f"retired-{c['id']}", "Retired", cidr,
                             f"Historical allocation {cidr}. {before.get('name', '')}. "
                             f"Previous owner {before.get('owner') or 'unrecorded'}.", origin="history")
            delta = []
            for field in ("name", "site", "owner", "state", "vlan", "gateway", "description"):
                if (before.get(field) or None) != (after.get(field) or None):
                    delta.append(f"{field} {before.get(field) or 'unset'} → {after.get(field) or 'unset'}")
            message = f"{c['action']} {cidr}. {c['message']}. " + ", ".join(delta)
            commit = add(f"change-{c['id']}", "Commit", f"Commit {c['commit_id']}", message,
                         recorded=c["recorded"], commit=c["commit_id"], action=c["action"],
                         origin="history", cidr=cidr)
            link(commit, "CHANGED", target)
            if c["action"] == "add-block":
                target = None

    if overlay:
        for n in overlay["nodes"]:
            nodes[n["id"]] = {**n, "origin": "synthetic"}
        for a, rel, b in overlay["links"]:
            link(by_cidr.get(a, a), rel, by_cidr.get(b, b))
    return Snapshot({"nodes": sorted(nodes.values(), key=lambda n: n["id"]),
                     "edges": sorted(edges.values(), key=lambda e: e["id"]), "questions": []})


def read_source(db, overlay):
    sites = db.execute("SELECT id,name,code,kind FROM sites ORDER BY id").fetchall()
    blocks = db.execute("""SELECT b.id,b.cidr::text AS cidr,b.name,b.state,b.description,
        b.parent_id,b.site_id,b.owner,b.vlan,b.vlan_type,host(b.gateway) AS gateway,s.name AS site
        FROM blocks b LEFT JOIN sites s ON b.site_id=s.id ORDER BY b.id""").fetchall()
    changes = db.execute("""SELECT d.id,d.commit_id,d.subject,d.action,d.before AS prior,
        d.after AS current,c.message,to_char(c.created_at AT TIME ZONE 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS recorded
        FROM commit_changes d JOIN commits c ON c.id=d.commit_id
        ORDER BY d.commit_id DESC,d.id DESC""").fetchall()
    types = db.execute("SELECT name FROM vlan_types ORDER BY name").fetchall()
    return project(sites, blocks, changes, types, overlay)
