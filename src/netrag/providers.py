"""Storage and offline retrieval. The original NetLedger database is never used."""
import hashlib
import json
import re
from contextlib import contextmanager

from .config import SetupError, hosted, require, setting, validate_aura
from .engine import Snapshot


def corpus_id(snapshot):
    ordered = [sorted(rows, key=lambda row: row["id"])
               for rows in (snapshot.nodes.values(), snapshot.edges)]
    data = json.dumps(ordered, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(data.encode()).hexdigest()[:24]


def documents(snapshot):
    return [n["name"] + " " + n["text"] for n in snapshot.nodes.values()]


class LocalHashEmbeddings:
    """Deterministic token counts for an offline lexical baseline."""
    def __call__(self, texts):
        result = []
        for text in texts:
            v = [0.0] * 256
            for word in re.findall(r"\w+", text.lower()):
                h = int.from_bytes(hashlib.sha256(word.encode()).digest()[:4], "big")
                v[h % len(v)] += 1
            result.append(v)
        return result


def use_aura():
    return hosted() and bool(setting("AURA_URI"))


class Neo4jStore:
    """Immutable demo revisions in their own label. No deletes or graph-wide reads."""
    def __init__(self, sample, slot=None):
        from neo4j import GraphDatabase
        self.sample = sample
        self.expected = corpus_id(sample)
        self.revision = slot or self.expected
        if use_aura():
            validate_aura()
            uri, user, password = map(setting, ("AURA_URI", "AURA_USER", "AURA_PASSWORD"))
            self.database = setting("AURA_DATABASE", "neo4j")
        else:
            require("NEO4J_PASSWORD")
            uri = setting("NEO4J_URI", "bolt://localhost:7687")
            user, password = setting("NEO4J_USER", "neo4j"), setting("NEO4J_PASSWORD")
            self.database = "neo4j"
        self.driver = GraphDatabase.driver(uri, auth=(user, password), connection_timeout=10,
                                           max_transaction_retry_time=8)

    def close(self):
        self.driver.close()

    @contextmanager
    def session(self):
        try:
            with self.driver.session(database=self.database) as session:
                yield session
        except SetupError:
            raise
        except Exception:
            raise SetupError("Neo4j operation failed. Check connectivity, credentials, "
                             "database and permissions.") from None

    def check(self):
        with self.session() as session:
            return session.run("RETURN 1 AS ok").single(strict=True)["ok"] == 1

    def seed(self):
        vecs = LocalHashEmbeddings()(documents(self.sample))
        rows = [{**n, "embedding": v, "revision": self.revision,
                 "uid": self.revision + ":" + n["id"]}
                for n, v in zip(self.sample.nodes.values(), vecs, strict=True)]
        links = [{"src": self.revision + ":" + e["from"], "dst": self.revision + ":" + e["to"],
                  "id": e["id"], "rel": e["rel"]} for e in self.sample.edges]
        with self.session() as s:
            s.run("CREATE CONSTRAINT nlweek2_uid IF NOT EXISTS "
                  "FOR (n:NLWeek2) REQUIRE n.uid IS UNIQUE").consume()
            s.execute_write(self._merge, rows, links)
        self.load()

    @staticmethod
    def _merge(tx, rows, links):
        tx.run("UNWIND $rows AS row MERGE (n:NLWeek2 {uid:row.uid}) "
               "ON CREATE SET n += row", rows=rows).consume()
        tx.run("UNWIND $links AS e MATCH (a:NLWeek2 {uid:e.src}), (b:NLWeek2 {uid:e.dst}) "
               "MERGE (a)-[r:NL_WEEK2_LINK {id:e.id}]->(b) ON CREATE SET r.rel=e.rel",
               links=links).consume()

    def load(self):
        with self.session() as s:
            nodes = [dict(r["n"]) for r in s.run(
                "MATCH (n:NLWeek2 {revision:$rev}) RETURN n ORDER BY n.id", rev=self.revision)]
            edges = [{"id": r["id"], "from": r["src"], "to": r["dst"], "rel": r["rel"]}
                     for r in s.run("MATCH (a:NLWeek2 {revision:$rev})-[r:NL_WEEK2_LINK]->"
                                    "(b:NLWeek2 {revision:$rev}) "
                                    "RETURN a.id AS src, b.id AS dst, r.rel AS rel, r.id AS id "
                                    "ORDER BY r.id", rev=self.revision)]
        for n in nodes:
            for key in ("uid", "revision", "embedding"):
                n.pop(key, None)
        data = Snapshot({"nodes": nodes, "edges": edges, "questions": self.sample.data["questions"]})
        if corpus_id(data) != self.expected:
            raise SetupError("Demo graph is missing or differs from the fixture. Check the seed.")
        return data

    def stage(self):
        """Apply an exact diff inside one inactive, installation-owned graph slot."""
        if not re.fullmatch(r"ipam-[0-9a-f]{32}-(cloud|local)-[ab]", self.revision):
            raise SetupError("Invalid graph slot.")
        with self.session() as s:
            s.run("CREATE CONSTRAINT nlweek2_uid IF NOT EXISTS "
                  "FOR (n:NLWeek2) REQUIRE n.uid IS UNIQUE").consume()
            stats = s.execute_write(self._diff)
        self.load()
        return stats

    def _diff(self, tx):
        slot = self.revision
        old = {}
        for record in tx.run("MATCH (n:NLWeek2 {revision:$slot}) RETURN n", slot=slot):
            n = dict(record["n"])
            old[n["id"]] = {k: v for k, v in n.items() if k not in ("uid", "revision", "embedding")}
        links = {r["id"]: (r["a"], r["rel"], r["b"]) for r in tx.run(
            "MATCH (a:NLWeek2 {revision:$slot})-[r:NL_WEEK2_LINK]->(b:NLWeek2 {revision:$slot}) "
            "RETURN a.id AS a, r.rel AS rel, b.id AS b, r.id AS id", slot=slot)}
        wanted = {e["id"]: (e["from"], e["rel"], e["to"]) for e in self.sample.edges}
        obsolete = [i for i, e in links.items() if wanted.get(i) != e]
        deleted = sorted(old.keys() - self.sample.nodes.keys())
        if obsolete:
            tx.run("MATCH (:NLWeek2 {revision:$slot})-[r:NL_WEEK2_LINK]->(:NLWeek2 {revision:$slot}) "
                   "WHERE r.id IN $ids DELETE r", slot=slot, ids=obsolete).consume()
        if deleted:
            tx.run("MATCH (n:NLWeek2 {revision:$slot}) WHERE n.id IN $ids DELETE n",
                   slot=slot, ids=deleted).consume()
        changed = [n for i, n in self.sample.nodes.items() if old.get(i) != n]
        vecs = LocalHashEmbeddings()([n["name"] + " " + n["text"] for n in changed])
        rows = [{**n, "revision": slot, "uid": slot + ":" + n["id"], "embedding": vec}
                for n, vec in zip(changed, vecs, strict=True)]
        if rows:
            tx.run("UNWIND $rows AS row MERGE (n:NLWeek2 {uid:row.uid}) SET n = row",
                   rows=rows).consume()
        new = [{"src": slot + ":" + a, "dst": slot + ":" + b, "id": i, "rel": rel}
               for i, (a, rel, b) in wanted.items() if links.get(i) != (a, rel, b)]
        if new:
            self._merge(tx, [], new)
        return {"nodes_written": len(rows), "nodes_removed": len(deleted),
                "links_written": len(new), "links_removed": len(obsolete)}

    def search(self, vector, limit=5):
        # Exact cosine within this revision keeps a 25-record benchmark reproducible.
        with self.session() as s:
            records = s.run("MATCH (n:NLWeek2 {revision:$rev}) "
                            "WITH n, vector.similarity.cosine(n.embedding,$vector) AS score "
                            "RETURN n.id AS id ORDER BY score DESC, id LIMIT $limit",
                            rev=self.revision, vector=vector, limit=limit)
            return [self.sample.nodes[r["id"]] for r in records]
