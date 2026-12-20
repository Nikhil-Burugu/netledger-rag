"""Read-only investigations over a provenance-bearing network snapshot."""
import ipaddress
import json
import re
from collections import deque
from pathlib import Path

from .config import ROOT
from .native import contains


def addresses_in(text):
    """Collect address literals in order, including compressed IPv6 and CIDR input."""
    found = []
    for token in re.findall(r"[0-9a-fA-F:.]+", text):
        raw = token.strip(".")
        if raw.count(":") < 2 and raw.count(".") != 3:
            continue
        try:
            addr = str(ipaddress.ip_address(raw))
        except ValueError:
            continue
        if addr not in found:
            found.append(addr)
    return found


class Snapshot:
    def __init__(self, data: dict):
        self.data = data
        self.nodes = {n["id"]: n for n in data["nodes"]}
        self.edges = data["edges"]
        if len(self.nodes) != len(data["nodes"]):
            raise ValueError("Duplicate node IDs")
        for e in self.edges:
            if e["from"] not in self.nodes or e["to"] not in self.nodes:
                raise ValueError("Dangling edge")

    @classmethod
    def load(cls, path: Path = ROOT / "data/hybrid_demo.json"):
        return cls(json.loads(path.read_text(encoding="utf-8")))

    def related(self, node_id, relation):
        return [self.nodes[e["to"]] for e in self.edges
                if e["from"] == node_id and e["rel"] == relation]

    def containing(self, address):
        try:
            ip = ipaddress.ip_address(address)
        except ValueError:
            return []
        found = []
        for n in self.nodes.values():
            if n["kind"] == "Block":
                net = ipaddress.ip_network(n["name"])
                if contains(str(net), str(ip)):
                    found.append((net.prefixlen, n))
        return [n for _, n in sorted(found, key=lambda x: -x[0])]

    def path(self, start, end):
        """Find a documented directed path. This does not simulate forwarding."""
        queue = deque([(start, [start])])
        seen = {start}
        while queue:
            current, path = queue.popleft()
            if current == end:
                return [self.nodes[x] for x in path]
            for n in self.related(current, "DOCUMENTED_NEXT"):
                if n["id"] not in seen:
                    seen.add(n["id"])
                    queue.append((n["id"], path + [n["id"]]))
        return []

    def endpoint_path(self, source, destination):
        """Resolve endpoints against the snapshot, then follow documented links."""
        src, dst = self.containing(source), self.containing(destination)
        if not src or not dst:
            return []
        start = self.related(src[0]["id"], "GATEWAY_DEVICE")
        end = self.related(dst[0]["id"], "IN_VNET")
        if not start or not end:
            return []
        path = self.path(start[0]["id"], end[0]["id"])
        return [src[0], *path, dst[0]] if path else []

    def discrepancies(self):
        planned = {n["name"] for n in self.nodes.values() if n["kind"] == "Block"}
        return [n for n in self.nodes.values() if n["kind"] == "Observation"
                and n.get("cidr") and n["cidr"] not in planned]

    def changes(self, block_id):
        return sorted([self.nodes[e["from"]] for e in self.edges
                       if e["rel"] == "CHANGED" and e["to"] == block_id],
                      key=lambda n: n.get("commit",0), reverse=True)

    def investigate(self, question: str):
        """Resolve explicit facts and retain ordered references for citations."""
        q = question.casefold()
        facts, checks, hypotheses, path = [], [], [], []
        evidence = {}

        def add(*records):
            for n in records:
                evidence[n["id"]] = n

        def cite(records):
            return " ".join(f"[{n['id']}]" for n in records)

        def finish(abstain=False):
            return {"findings": facts, "evidence": list(evidence.values()), "abstain": abstain,
                    "hypotheses": hypotheses, "checks": checks, "documented_path": path,
                    "limitations": ["Synthetic snapshot. Live forwarding is unverified."]}

        addresses = addresses_in(question)
        matched = [n for n in self.nodes.values() if n["kind"] != "Retired" and
                   re.search(r"(?<!\w)" + re.escape(n["name"].casefold()) + r"(?!\w)", q)]
        if len(addresses) == 1 and any(w in q for w in ("delet", "removed", "previously used", "retired")):
            retired = [n for n in self.nodes.values() if n["kind"] == "Retired"
                       and contains(n["name"], addresses[0])]
            for n in retired:
                add(n, *self.changes(n["id"]))
                facts.append(f"{n['text']} [{n['id']}]")
                facts.extend(f"{c['name']} [{c['id']}]. {c['text']}" for c in self.changes(n["id"]))
            if not retired:
                facts.append("No retired allocation is recorded for this address.")
            return finish(abstain=not retired)
        if not addresses and any(w in q for w in ("incident", "outage", "previously", "past failure")):
            terms = set(re.findall(r"\w+", q)) - {"the","was","have","we","a","an","for","did","previously","incident","outage","before","is","any","issues","previous","past","failure","with","what","to","which","affected","connectivity","experienced","did","related"}
            for n in self.nodes.values():
                if n["kind"] == "Incident" and (not terms or terms & set(re.findall(r"\w+", n["text"].lower()))):
                    add(n, *self.related(n["id"], "AFFECTED"))
                    facts.append(f"{n['name']} [{n['id']}]. {n['text']}")
            if not evidence:
                facts.append("No related incident is recorded.")
            return finish(abstain=not evidence)
        if any(w in q for w in ("maintenance", "depend", "affected", "impact")):
            for device in (n for n in matched if n["kind"] == "Device"):
                add(device)
                for app in (n for n in self.nodes.values() if n["kind"] == "Application"):
                    for subnet in self.related(app["id"], "USES_SUBNET"):
                        for vnet in self.related(subnet["id"], "IN_VNET"):
                            hops = self.path(device["id"], vnet["id"])
                            if hops:
                                add(app, subnet, *hops)
                                facts.append(f"{app['name']} [{app['id']}] has a documented dependency via "
                                             f"{device['name']} [{device['id']}]. Actual impact is unverified.")
                if not facts:
                    facts.append("No downstream application is documented for this device.")
                return finish()
        if not addresses:
            teams = {n["id"] for n in matched if n["kind"] == "Team"}
            sites = {n["id"] for n in matched if n["kind"] == "Site"}
            kinds = {n["name"] for n in matched if n["kind"] == "VLANType"}
            recent = any(w in q for w in ("recent", "changed", "history", "introduced"))
            if teams or kinds or sites or recent:
                for b in self.nodes.values():
                    if b["kind"] != "Block":
                        continue
                    owners = self.related(b["id"], "OWNED_BY")
                    places = self.related(b["id"], "IN_SITE")
                    if "branch offices" in q and not any(p["name"].lower().startswith("branch ") for p in places):
                        continue
                    if teams and not teams.intersection(o["id"] for o in owners):
                        continue
                    if sites and not sites.intersection(s["id"] for s in places):
                        continue
                    if kinds and b.get("vlan_type") not in kinds:
                        continue
                    if recent and not (teams or sites or kinds):
                        terms = set(re.findall(r"\w+", q)) - {"why","did","what","was","recent","recently","changed","changes","change","the","for","in","which","were","introduced","during","environment","networks","owner","history","of","show","me"}
                        history = self.changes(b["id"])
                        if not history or (terms and not any(terms <= set(re.findall(r"\w+", c["text"].lower())) for c in history)):
                            continue
                    add(b, *owners, *places)
                    facts.append(f"{b['text']} [{b['id']}]")
                    if recent:
                        for c in self.changes(b["id"])[:3]:
                            add(c)
                            facts.append(f"{c.get('recorded','')} {c['name']} [{c['id']}]. {c['text']}")
                if evidence:
                    return finish()
        blocks = {}
        for raw in addresses:
            found = self.containing(raw)
            if not found:
                facts.append(f"No allocation covers {raw} in this snapshot.")
                return finish(abstain=True)
            blocks[raw] = found[0]

        if len(addresses) == 2:
            path = self.endpoint_path(*addresses)
        elif any(w in q for w in ("path", "route", "reach", "between")):
            endpoints = sorted([n for n in matched if n["kind"] in ("Device", "VNet")],
                               key=lambda n: q.index(n["name"].casefold()))
            if len(endpoints) == 2:
                path = self.path(endpoints[0]["id"], endpoints[1]["id"])
        if path:
            add(*path)
            facts.append("Documented path " + " → ".join(
                f"{n['name']} [{n['id']}]" for n in path) + ". Live forwarding is unverified.")
            hypotheses.append({"hypothesis": "Effective forwarding or policy could differ from the documented path.",
                               "evidence": [n["id"] for n in path], "status": "Unverified"})
            checks.append("Verify the effective route in the source routing domain and the return path.")
        elif len(addresses) == 2 or ("path" in q and matched):
            facts.append("No complete documented path was found for these endpoints.")
            checks.append("Confirm endpoint direction, gateway and route documentation.")
            return finish(abstain=True)

        for raw, block in blocks.items():
            add(block)
            owners = self.related(block["id"], "OWNED_BY")
            sites = self.related(block["id"], "IN_SITE")
            add(*owners, *sites)
            facts.append(f"{raw} falls within {block['name']} [{block['id']}].")
            for label, items in (("Owner", owners), ("Site", sites)):
                value = ", ".join(f"{n['name']} [{n['id']}]" for n in items)
                facts.append(f"{label} — " + (value or "missing from this record") + ".")
            if any(w in q for w in ("routing domain", "vrf")):
                add(*self.related(block["id"], "IN_VRF"))
            if any(w in q for w in ("chang", "history", "commit", "reserved", "why was", "created")):
                changes = self.changes(block["id"])
                add(*changes)
                facts.extend(f"{c.get('recorded','')} {c['name']} [{c['id']}]. {c['text']}" for c in changes)
                if not changes:
                    facts.append("No change history is recorded for this block.")
                checks.append("Compare the recorded intent with the deployment record.")

        for n in matched:
            add(n)
            for subnet in self.related(n["id"], "USES_SUBNET"):
                owners = self.related(subnet["id"], "OWNED_BY")
                add(subnet, *owners)
                facts.append(f"{n['name']} {cite([n])} uses {subnet['name']} {cite([subnet])}.")
                facts.extend(f"{o['name']} {cite([o])} owns this subnet." for o in owners)
            if n["kind"] == "Commit":
                facts.append(f"{n['name']} {cite([n])}. {n['text']}")

        if any(w in q for w in ("discrepanc", "drift", "scan", "observed", "unplanned", "mismatch")):
            differences = self.discrepancies()
            observations = [n for n in self.nodes.values() if n["kind"] == "Observation"]
            if addresses:
                observations = [n for n in observations if any(
                    contains(n["cidr"], ip) for ip in addresses)]
            if any(w in q for w in ("discrepanc", "drift", "unplanned", "mismatch", "missing from")):
                observations = [n for n in observations if n in differences]
            for obs in observations:
                add(obs)
                add(*(self.nodes[e["from"]] for e in self.edges
                      if e["rel"] == "DESCRIBES" and e["to"] == obs["id"]))
                add(*self.related(obs["id"], "OBSERVED"))
                facts.append(f"{obs['text']} {cite([obs])}")
                if obs in differences:
                    hypotheses.append({"hypothesis": "The allocation plan may lag the observation.",
                                       "evidence": [obs["id"]], "status": "Unverified"})
            if not observations:
                facts.append("No matching observation was found.")
            checks.append("Compare the observation timestamp and CIDR with the latest approved plan.")

        if any(w in q for w in ("https", "troubleshoot", "cannot reach", "tcp 443")):
            for n in self.nodes.values():
                if n["kind"] == "Document" and self.related(n["id"], "DESCRIBES"):
                    targets = self.related(n["id"], "DESCRIBES")
                    if any(t["kind"] in ("Device", "Route") for t in targets):
                        add(n)
                        checks.append(f"{n['text']} {cite([n])}")
            if not path:
                facts.append("The snapshot includes verification guidance. A live cause is unknown.")

        return finish()

    def vector_baseline(self, question, embed, limit=5):
        """Vector-only retrieval using the same embedding function as the graph pipeline."""
        def cosine(a, b):
            return sum(x*y for x, y in zip(a, b)) / (
                sum(x*x for x in a)**0.5 * sum(y*y for y in b)**0.5 or 1)
        nodes = list(self.nodes.values())
        vectors = embed([n["name"] + " " + n["text"] for n in nodes])
        query = embed([question])[0]
        return [n for _, n in sorted(zip((cosine(query, v) for v in vectors), nodes),
                                     key=lambda x: -x[0])[:limit]]

    def graph_search(self, question, limit=5):
        """Expand named entities up to two hops, ranking by distance and token overlap."""
        stop = {"the", "is", "a", "in", "of", "for", "to", "what", "which", "who", "does",
                "how", "can", "did", "has", "have", "are", "on", "with", "and", "was", "my",
                "it", "where", "why", "about", "from", "at", "by", "or", "an", "do"}
        def tokens(text):
            return {word.strip(".") for word in re.findall(r"[\w.-]+", text.lower())} - stop - {""}
        words = tokens(question)
        q = question.lower()
        seeds = {n["id"] for n in self.nodes.values() if n["name"].lower() in q}
        for raw in addresses_in(question):
            blocks = self.containing(raw)
            if blocks:
                seeds.add(blocks[0]["id"])
        if not seeds:
            scores = [(len(words & tokens(n["text"])), n["id"])
                      for n in self.nodes.values()]
            best = max((s for s, _ in scores), default=0)
            seeds = {i for s, i in scores if s == best and s > 0}
        distance = {i: 0 for i in seeds}
        frontier = seeds
        for depth in (1, 2):
            following = set()
            for e in self.edges:
                if e["from"] in frontier and e["to"] not in distance:
                    following.add(e["to"])
                if e["to"] in frontier and e["from"] not in distance:
                    following.add(e["from"])
            distance.update({i: depth for i in following})
            frontier = following
        def rank(i):
            n = self.nodes[i]
            overlap = len(words & tokens(n["name"] + " " + n["text"]))
            return (distance[i], -overlap, i)
        return [self.nodes[i] for i in sorted(distance, key=rank)[:limit]]
