"""Incremental Pinecone writes with a local content-addressed embedding cache."""
import hashlib
import re
import time

from psycopg.types.json import Jsonb

from .cloud import EMBED_MODEL, MistralEmbeddings, Pinecone
from .config import SetupError
from .providers import documents


def chunks(items, size=64):
    items = list(items)
    for i in range(0, len(items), size):
        yield items[i:i + size]


def digest(text):
    return hashlib.sha256((EMBED_MODEL + "\0" + text).encode()).hexdigest()


def index_for(data, slot):
    if not re.fullmatch("ipam-[0-9a-f]{32}-cloud-[ab]", slot):
        raise SetupError("Invalid vector slot.")
    index = Pinecone(data)
    index.namespace = slot + "-" + EMBED_MODEL
    index.connect()
    return index


def inventory(index, ids):
    actual = {}
    for batch in chunks(sorted(ids)):
        result = index._call("GET", index.base + "/vectors/fetch",
                             params={"namespace": index.namespace, "ids": batch})
        for key, v in result.get("vectors", {}).items():
            actual[key] = (v.get("metadata") or {}).get("digest", "")
    return actual


def fill_cache(db, missing, texts, embed):
    vectors = {}
    for batch in chunks(missing):
        hits = db.execute("SELECT digest, embedding FROM sync_embeddings WHERE digest = ANY(%s)",
                          (batch,)).fetchall()
        vectors.update({r["digest"]: r["embedding"] for r in hits})
    unseen = sorted(set(missing) - vectors.keys())
    for batch in chunks(unseen, 32):
        values = embed([texts[d] for d in batch])
        with db.transaction():
            for d, v in zip(batch, values, strict=True):
                db.execute("INSERT INTO sync_embeddings VALUES (%s,%s) ON CONFLICT DO NOTHING", (d, v))
                vectors[d] = v
    return vectors, len(unseen)


def stage_vectors(db, data, slot, force=False):
    index = index_for(data, slot)
    docs = documents(data)
    texts = {digest(t): t for t in docs}
    desired = {i: digest(t) for i, t in zip(data.nodes, docs, strict=True)}
    previous = db.execute("SELECT manifest FROM sync_slots WHERE slot=%s", (slot,)).fetchone()
    known = (previous["manifest"] if previous else {}) | desired
    # Persist every attempted ID before remote writes, even on a partial batch failure.
    db.execute("""INSERT INTO sync_slots VALUES (%s,%s) ON CONFLICT(slot)
                  DO UPDATE SET manifest=excluded.manifest""", (slot, Jsonb(known)))
    actual = inventory(index, known)
    removed = sorted(actual.keys() - desired.keys())
    changed = [i for i in desired if force or actual.get(i) != desired[i]]
    vectors, embedded = fill_cache(db, {desired[i] for i in changed}, texts, MistralEmbeddings())
    for batch in chunks(removed):
        index._call("POST", index.base + "/vectors/delete",
                    json={"namespace": index.namespace, "ids": batch})
    for batch in chunks(changed):
        rows = [{"id": i, "values": vectors[desired[i]], "metadata": {"digest": desired[i]}}
                for i in batch]
        response = index._call("POST", index.base + "/vectors/upsert",
                               json={"namespace": index.namespace, "vectors": rows})
        if response.get("upsertedCount") != len(rows):
            raise SetupError("Incomplete vector write.")
    for attempt in range(10):
        if attempt:
            time.sleep(1.5)
        if inventory(index, known) == desired:
            db.execute("UPDATE sync_slots SET manifest=%s WHERE slot=%s", (Jsonb(desired), slot))
            return {"vectors_written": len(changed), "vectors_removed": len(removed),
                    "embedded": embedded, "vectors": len(desired)}
    raise SetupError("Vector changes still pending verification.")
