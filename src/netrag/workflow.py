"""LangGraph investigation workflow and shared top-five ranking."""
import re
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from .config import SetupError
from .engine import Snapshot


class State(TypedDict, total=False):
    question: str
    investigation: dict
    answer: str
    answer_source: str
    warning: str


def combine(facts, graph, vector, limit=5):
    """Keep tool matches first, then fuse graph and vector ranks without raw scores."""
    scores = {}
    records = {n["id"]: n for n in facts}
    candidates = {}
    for ranking in (graph, vector):
        for rank, node in enumerate(ranking, 1):
            key = node["id"]
            scores[key] = scores.get(key, 0) + 1 / (10 + rank)
            candidates[key] = node
    for key in sorted(scores, key=lambda i: -scores[i]):
        records.setdefault(key, candidates[key])
    return list(records.values())[:limit]


def cited(answer, evidence):
    refs = re.findall(r"\[([^\[\]]+)\]", answer)
    return bool(refs) and set(refs) <= {n["id"] for n in evidence}


def build_workflow(snapshot: Snapshot, model=None, vector_search=None):
    def retrieve(state):
        question = state["question"]
        result = snapshot.investigate(question)
        graph = snapshot.graph_search(question)
        if not graph and not result["evidence"]:
            result["abstain"] = True
        ranked, vector = [], []
        if not result["abstain"]:
            vector = vector_search(question) if vector_search else []
            ranked = combine(result["evidence"], graph, vector)
        result["top_five"] = [n["id"] for n in ranked]
        # Expose how the final context was assembled without changing the prompt or ranking.
        tool_ids = [n["id"] for n in result["evidence"]]
        result["retrieval"] = {
            "tools": tool_ids,
            "graph": [n["id"] for n in graph],
            "vector": [n["id"] for n in vector],
            "added": [key for key in result["top_five"] if key not in tool_ids],
        }
        # Preserve all direct tool citations even when the path exceeds five hops.
        all_nodes = {n["id"]: n for n in result["evidence"] + ranked}
        result["evidence"] = list(all_nodes.values())
        result["links"] = [e for e in snapshot.edges
                           if e["from"] in all_nodes and e["to"] in all_nodes]
        return {"investigation": result}

    def generate(state):
        result = state["investigation"]
        evidence = result["evidence"]
        facts = "\n".join(result["findings"])
        if result["abstain"] or not evidence:
            return {"answer": facts or "No matching evidence was found in the snapshot.",
                    "answer_source": "insufficient evidence"}
        warning = ""
        if model:
            try:
                answer = model.answer(state["question"], result)
                if cited(answer, evidence):
                    return {"answer": answer, "answer_source": "OpenRouter"}
                warning = "Model citations were missing or unknown. Showing recorded evidence."
            except SetupError as exc:
                warning = str(exc) + " Showing recorded evidence."
        quotes = "\n".join(f"[{n['id']}] {n['text']}" for n in evidence[:3])
        return {"answer": facts or quotes, "answer_source": "snapshot", "warning": warning}

    graph = StateGraph(State)
    graph.add_node("retrieve", retrieve)
    graph.add_node("generate", generate)
    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "generate")
    graph.add_edge("generate", END)
    return graph.compile()
