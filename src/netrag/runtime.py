"""Lifecycle shared by API, evaluation and MCP."""
from functools import lru_cache

from .cloud import MistralEmbeddings, OpenRouter, Pinecone
from .config import hosted, setting, tracing, validate
from .engine import Snapshot
from .providers import LocalHashEmbeddings, Neo4jStore, use_aura
from .workflow import build_workflow


def langfuse_client():
    from langfuse import get_client
    return get_client()


class Runtime:
    def __init__(self):
        validate()
        self.store = None
        self.index = None
        self.trace = None
        self.data = Snapshot.load()
        try:
            if hosted() or setting("RAG_BACKEND") == "neo4j":
                self.store = Neo4jStore(self.data)
                self.data = self.store.load()
            if hosted():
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

    def search(self, question):
        if self.index or self.store:
            return (self.index or self.store).search(self.embed([question])[0])
        return self.data.vector_baseline(question, self.embed)

    def investigate(self, question):
        config = {}
        if self.trace:
            from langfuse.langchain import CallbackHandler
            config["callbacks"] = [CallbackHandler()]
        return self.workflow.invoke({"question": question}, config=config)

    def health(self):
        graph = "Neo4j Aura" if use_aura() else ("Neo4j" if self.store else "Memory")
        return {"status": "ok", "profile": "cloud" if hosted() else "local",
                "graph": graph, "nodes": len(self.data.nodes), "links": len(self.data.edges),
                "embedding": "mistral-embed" if hosted() else "local-hash-256",
                "vectors": "Pinecone" if hosted() else graph,
                "generation": "OpenRouter" if hosted() else "Snapshot",
                "langfuse": tracing(), "dataset": "synthetic"}


@lru_cache(maxsize=1)
def runtime():
    return Runtime()


def snapshot():
    return runtime().data
