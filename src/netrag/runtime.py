"""Lifecycle shared by API, evaluation and MCP."""
from functools import lru_cache
from threading import RLock

from .cloud import MistralEmbeddings, OpenRouter, Pinecone
from .config import SetupError, hosted, setting, tracing, validate
from .engine import Snapshot
from .providers import LocalHashEmbeddings, Neo4jStore, use_aura
from .workflow import build_workflow


def langfuse_client():
    from langfuse import get_client
    return get_client()


class Runtime:
    def __init__(self, publication=None):
        validate()
        self.store = None
        self.index = None
        self.slot = publication["slot"] if publication else None
        self.index_lock = RLock()
        self.trace = None
        self.version = publication["version"] if publication else 0
        self.revision = publication["revision"] if publication else None
        self.data = Snapshot(publication["payload"]) if publication else Snapshot.load()
        try:
            if not publication and (hosted() or setting("RAG_BACKEND") == "neo4j"):
                self.store = Neo4jStore(self.data)
                self.data = self.store.load()
            if hosted():
                if not publication:
                    self.index = Pinecone(self.data)
                    self.index.connect()
                    self.index.verify()
                self.embed = MistralEmbeddings()
                self.model = OpenRouter()
                if tracing():
                    self.trace = langfuse_client()
            else:
                self.embed = LocalHashEmbeddings()
                self.model = None
            self.workflow = build_workflow(self.data, self.model, self.search)
        except Exception:
            self.close()
            raise

    def close(self):
        if self.store:
            self.store.close()
        if self.trace:
            self.trace.flush()

    def vector_index(self):
        # Reading verified IPAM facts must work even if Pinecone is temporarily offline.
        with self.index_lock:
            if self.slot and hosted() and self.index is None:
                from .vector_sync import index_for
                self.index = index_for(self.data, self.slot)
            return self.index

    def search(self, question):
        if self.vector_index() or self.store:
            hits = (self.index or self.store).search(self.embed([question])[0])
            if self.version and runtime().version != self.version:
                raise SetupError("IPAM changed during retrieval. Please retry.")
            return hits
        return self.data.vector_baseline(question, self.embed)

    def investigate(self, question):
        config = {}
        if self.trace:
            from langfuse.langchain import CallbackHandler
            config["callbacks"] = [CallbackHandler()]
        result = self.workflow.invoke({"question": question}, config=config)
        if getattr(self, "version", 0):
            result["revision"] = self.revision
        return result

    def health(self):
        graph = "Neo4j Aura" if use_aura() else ("Neo4j" if self.store or self.version else "Memory")
        return {"status": "ok", "profile": "cloud" if hosted() else "local",
                "graph": graph, "nodes": len(self.data.nodes), "links": len(self.data.edges),
                "embedding": "mistral-embed" if hosted() else "local-hash-256",
                "revision": self.revision, "version": self.version,
                "vectors": "Pinecone" if hosted() else ("Memory" if self.version else graph),
                "generation": "OpenRouter" if hosted() else "Snapshot",
                "langfuse": tracing(), "dataset": "synthetic"}


@lru_cache(maxsize=1)
def fixture_runtime():
    return Runtime()


_lock = RLock()
_active = None


def runtime():
    """A request uses a single verified publication. Refresh on the next request."""
    global _active
    if not setting("SYNC_DSN"):
        return fixture_runtime()
    from .sync import connect, published
    with _lock, connect() as db:
        current = published(db)
        if not current:
            raise SetupError("Initial IPAM synchronization is pending. Check Synchronization.")
        if _active is None or current["version"] != _active.version:
            _active = Runtime(published(db, full=True))
        return _active


def shutdown():
    global _active
    if _active:
        _active.close()
        _active = None
    if fixture_runtime.cache_info().currsize:
        fixture_runtime().close()
        fixture_runtime.cache_clear()


def snapshot():
    return runtime().data
