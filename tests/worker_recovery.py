"""Exercise real PostgreSQL transitions using disposable session-local tables and fake providers."""
from contextlib import nullcontext
from unittest.mock import Mock, patch

from netrag import sync
from netrag.engine import Snapshot
from netrag.vector_sync import stage_vectors


def verify(db):
    db.execute("SET search_path = pg_temp, pg_catalog")
    # No public schema on the search path. Only copy definitions, never data.
    for table in ("sync_identity", "sync_live", "sync_outbox", "sync_slots", "sync_embeddings"):
        db.execute(f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL)")
    db.execute("INSERT INTO sync_identity DEFAULT VALUES")
    queue = "INSERT INTO sync_outbox(reason) VALUES ('reconcile')"
    db.execute(queue)
    sample = Snapshot.load()
    graph = Mock()
    graph.return_value.stage.side_effect = lambda: {}
    graph.return_value.load.return_value = sample
    vectors = Mock(return_value={"vectors": len(sample.nodes), "embedded": 0})

    def run():
        return sync.process(db, graph_factory=graph, vector_writer=vectors)

    def state():
        return db.execute("SELECT * FROM sync_outbox ORDER BY id DESC LIMIT 1").fetchone()

    with patch.object(sync, "read_source", return_value=sample) as read, \
            patch.object(sync, "hosted", return_value=True), \
            patch.object(sync, "consistent", return_value=True):
        assert run() and sync.published(db)["version"] == 1
        old = sync.published(db)
        db.execute(queue)
        assert run() and sync.published(db) == old and vectors.call_count == 1
        db.execute("INSERT INTO sync_outbox(reason) VALUES ('rebuild')")
        vectors.side_effect = TimeoutError("sensitive provider response")
        for attempt in range(1, 6):
            db.execute("UPDATE sync_outbox SET ready_at=now() WHERE state='retrying'")
            assert not run() and sync.published(db) == old
            row = state()
            assert row["attempts"] == attempt and row["error"] == "vectors / TimeoutError"
            assert row["state"] == ("failed" if attempt == 5 else "retrying")
        assert not run()
        with patch.object(sync, "connect", return_value=nullcontext(db)):
            assert sync.enqueue("retry") == {"queued": 1}
        vectors.side_effect = None
        assert run() and state()["state"] == "synchronized"
        assert sync.published(db)["version"] == 2 and sync.published(db)["slot"] != old["slot"]
        db.execute(queue)
        read.side_effect = ValueError("bad sample")
        assert not run() and state()["state"] == "retrying" and state()["error"] == "source / ValueError"
        assert sync.published(db)["version"] == 2

    remote = {}
    interrupted = True

    def request(method, url, **kwargs):
        nonlocal interrupted
        if method == "GET":
            return {"vectors": {i: remote[i] for i in kwargs["params"]["ids"] if i in remote}}
        body = kwargs["json"]
        if url.endswith("/delete"):
            for i in body["ids"]:
                remote.pop(i, None)
            return {}
        for v in body["vectors"]:
            remote[v["id"]] = v
            if interrupted:
                interrupted = False
                raise TimeoutError()
        return {"upsertedCount": len(body["vectors"])}

    index = Mock(base="mock", namespace="temporary")
    index._call.side_effect = request
    embed = Mock(side_effect=lambda texts: [[0.2] for _ in texts])
    with patch("netrag.vector_sync.index_for", return_value=index), \
            patch("netrag.vector_sync.MistralEmbeddings", return_value=embed):
        try:
            stage_vectors(db, sample, "temporary")
            raise AssertionError("Expected interrupted upsert")
        except TimeoutError:
            assert len(remote) == 1
        assert stage_vectors(db, sample, "temporary")["vectors_written"] == len(sample.nodes) - 1
        assert stage_vectors(db, sample, "temporary")["vectors_written"] == 0
        reduced = Snapshot({"nodes": list(sample.nodes.values())[1:], "edges": [], "questions": []})
        assert stage_vectors(db, reduced, "temporary")["vectors_removed"] == 1
        assert set(remote) == set(reduced.nodes) and embed.call_count == 1
    print("PASS no-op, retry limit, atomic recovery, source failure, interrupted batch, cache, scoped delete")


if __name__ == "__main__":
    with sync.connect() as connection:
        verify(connection)
