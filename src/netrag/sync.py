"""Transactional outbox and verified publication for the synthetic Week 2 application."""
import json
import logging
import time

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .config import ROOT, SetupError, hosted, setting, validate
from .projection import read_source
from .providers import Neo4jStore, corpus_id
from .vector_sync import digest, index_for, inventory, stage_vectors
from .providers import documents

LOCK = 734290118
MAX_ATTEMPTS = 5


def profile():
    return "cloud" if hosted() else "local"


def connect():
    if not setting("SYNC_DSN"):
        raise SetupError("Synchronization requires the integrated demo database.")
    return psycopg.connect(setting("SYNC_DSN"), autocommit=True, row_factory=dict_row, connect_timeout=4)


def published(db, full=False):
    cols = "profile,version,slot,revision,published_at,metrics"
    if full:
        cols += ",payload"
    return db.execute(f"SELECT {cols} FROM sync_live WHERE profile=%s", (profile(),)).fetchone()


def status():
    with connect() as db, db.transaction():
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        live = published(db)
        counts = db.execute("""SELECT count(*) AS total, count(*) FILTER
            (WHERE state NOT IN ('synchronized','superseded')) AS outstanding,
            count(*) FILTER (WHERE state='failed') AS failed FROM sync_outbox""").fetchone()
        rows = db.execute("""SELECT id,commit_id,state,reason,attempts,error,created_at,finished_at
               FROM sync_outbox ORDER BY id DESC LIMIT 12""").fetchall()
        blocks = db.execute("SELECT count(*) AS n FROM blocks").fetchone()["n"]
        return {"profile": profile(), "live": live, "blocks": blocks, **counts, "events": rows,
                "stale": not live or counts["outstanding"] > 0}


def enqueue(mode):
    with connect() as db, db.transaction():
        if mode == "retry":
            rows = db.execute("""UPDATE sync_outbox SET state='pending', attempts=0,
                ready_at=now(),error=NULL WHERE state IN ('failed','retrying')""")
            return {"queued": rows.rowcount}
        if mode not in ("rebuild", "reconcile"):
            raise SetupError("Unknown synchronization operation.")
        db.execute("SELECT pg_advisory_xact_lock(%s)", (LOCK + 1,))
        return {"queued": db.execute("""INSERT INTO sync_outbox(reason)
            SELECT %s WHERE NOT EXISTS (SELECT 1 FROM sync_outbox WHERE reason=%s
            AND state IN ('pending','processing','partial','retrying'))""", (mode, mode)).rowcount}


def claim(db, periodic):
    with db.transaction():
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        current = published(db)
        due = db.execute("""SELECT id FROM sync_outbox WHERE state IN ('pending','retrying')
                    AND ready_at<=now() LIMIT 1""").fetchone()
        if not due and not periodic:
            return None
        if not due and db.execute("""SELECT 1 FROM sync_outbox WHERE state IN
                  ('failed','retrying') LIMIT 1""").fetchone():
            return None
        if not due:
            db.execute("INSERT INTO sync_outbox(reason) VALUES ('reconcile')")
        rows = db.execute("""UPDATE sync_outbox SET state='processing',attempts=attempts+1,error=NULL
                   WHERE state IN ('pending','retrying','failed')
                   RETURNING id,attempts,reason""").fetchall()
        scope = db.execute("SELECT scope FROM sync_identity").fetchone()["scope"].hex
        try:
            with db.transaction():  # Savepoint protects the claimed IDs on source errors.
                overlay = json.loads((ROOT / "data/topology.json").read_text(encoding="utf-8"))
                data = read_source(db, overlay)
        except Exception as exc:
            data = exc
        return rows, current, scope, data


def consistent(sample, slot):
    store = Neo4jStore(sample, slot)
    try:
        try:
            store.load()
        except (SetupError, ValueError):
            return False
        if hosted():
            index = index_for(sample, slot)
            expected = dict(zip(sample.nodes, map(digest, documents(sample)), strict=True))
            return inventory(index, expected) == expected
        return True
    finally:
        store.close()


def process(db, periodic=False, *, graph_factory=Neo4jStore, vector_writer=stage_vectors):
    work = claim(db, periodic)
    if not work:
        return False
    rows, live, scope, sample = work
    ids = sorted(row["id"] for row in rows)
    force = any(row["reason"] == "rebuild" for row in rows)
    started = time.monotonic()
    phase = "source"
    try:
        if isinstance(sample, Exception):
            raise sample
        rev = corpus_id(sample)
        phase = "graph"
        if live and rev == live["revision"] and not force and consistent(sample, live["slot"]):
            db.execute("""UPDATE sync_outbox SET state='synchronized',finished_at=now(),
                       revision=%s WHERE id=ANY(%s)""", (rev, ids))
            return True
        side = "b" if live and live["slot"].endswith("-a") else "a"
        slot = f"ipam-{scope}-{profile()}-{side}"
        store = graph_factory(sample, slot)
        try:
            stats = store.stage()
            verified = store.load()
        finally:
            store.close()
        db.execute("UPDATE sync_outbox SET state='partial' WHERE id=ANY(%s)", (ids,))
        phase = "vectors"
        if hosted():
            stats.update(vector_writer(db, verified, slot, force))
        else:
            stats.update(vectors=len(verified.nodes), embedded=0)
        phase = "publish"
        stats.update(nodes=len(verified.nodes), links=len(verified.edges),
                     blocks=sum(n["kind"] == "Block" for n in verified.nodes.values()),
                     seconds=round(time.monotonic() - started, 2))
        with db.transaction():
            db.execute("""INSERT INTO sync_live(profile,slot,version,revision,payload,metrics)
                VALUES (%s,%s,1,%s,%s,%s) ON CONFLICT(profile) DO UPDATE
                SET slot=excluded.slot,version=sync_live.version+1, revision=excluded.revision,
                    payload=excluded.payload, metrics=excluded.metrics, published_at=now()""",
                       (profile(), slot, rev, Jsonb(verified.data), Jsonb(stats)))
            db.execute("""UPDATE sync_outbox SET state=CASE WHEN attempts > 1 AND id<>%s
                AND error IS NULL THEN 'superseded' ELSE 'synchronized' END,
                finished_at=now(),revision=%s WHERE id=ANY(%s)""", (ids[-1], rev, ids))
        print(f"Published {profile()} revision {rev} with {stats['nodes']} nodes in {stats['seconds']}s", flush=True)
        return True
    except Exception as exc:
        # Avoid provider bodies, connection strings and record contents in diagnostics.
        error = f"{phase} / {type(exc).__name__}"
        if isinstance(exc, SetupError):
            error += " / " + str(exc)[:140]
        db.execute("""UPDATE sync_outbox SET
                    state=CASE WHEN attempts >= %s THEN 'failed' ELSE 'retrying' END,
                    error=%s,ready_at=now()+least(60,power(2,least(attempts,6)))*interval '1 second'
                    WHERE id=ANY(%s)""", (MAX_ATTEMPTS, error, ids))
        print("Sync deferred", error, flush=True)
        return False


def worker():
    logging.disable(logging.CRITICAL)
    validate()
    while True:
        try:
            with connect() as db:
                # One session owns the worker lock. PostgreSQL releases it after a crash.
                if not db.execute("SELECT pg_try_advisory_lock(%s) AS acquired", (LOCK,)).fetchone()["acquired"]:
                    time.sleep(3)
                    continue
                db.execute("""UPDATE sync_outbox SET state='pending',ready_at=now()
                              WHERE state IN ('processing','partial')""")
                # A profile switch needs its own catch-up even if another profile consumed events.
                db.execute("INSERT INTO sync_outbox(reason) VALUES ('startup')")
                next_check = time.monotonic() + 300
                while True:
                    periodic = time.monotonic() >= next_check
                    process(db, periodic)
                    if periodic:
                        next_check = time.monotonic() + 300
                    time.sleep(2)
        except Exception as exc:
            print("Worker reconnecting", type(exc).__name__, flush=True)
            time.sleep(4)


if __name__ == "__main__":
    worker()
