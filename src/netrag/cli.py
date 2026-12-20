"""CLI for offline configuration checks, connectivity, seeding and evaluation."""
import argparse
import json
import logging
from collections import Counter
from pathlib import Path
from statistics import mean

from .cloud import MistralEmbeddings, Pinecone, request
from .config import (CLOUD_KEYS, TRACE_KEYS, SetupError, hosted, setting,
                     tracing, validate, validate_aura)
from .engine import Snapshot
from .providers import Neo4jStore, corpus_id, use_aura
from .runtime import Runtime, langfuse_client
from .workflow import combine


def evaluate(data, embed, search=None):
    questions = data.data["questions"]
    vectors = embed([q["question"] for q in questions]) if search else None
    results = []
    for i, item in enumerate(questions):
        question, gold = item["question"], set(item["gold"])
        graph = data.graph_search(question)
        vector = search(vectors[i]) if search else data.vector_baseline(question, embed)
        hybrid = combine(data.investigate(question)["evidence"], graph, vector, question=question)
        row = {"question": question, "gold": sorted(gold)}
        for name, candidates in (("graph", graph), ("vector", vector), ("hybrid", hybrid)):
            row[name] = [n["id"] for n in candidates]
            row[name + "_recall_at_5"] = len(gold.intersection(row[name])) / len(gold)
            row[name + "_missing"] = sorted(gold.difference(row[name]))
        diff = row["graph_recall_at_5"] - row["vector_recall_at_5"]
        row["winner"] = "graph" if diff > 0 else "vector" if diff < 0 else "tie"
        results.append(row)
    return results


def report(output):
    rt = Runtime()
    try:
        retriever = rt.index or rt.store
        rows = evaluate(rt.data, rt.embed, retriever.search if retriever else None)
        summary = {**rt.health(), "revision": corpus_id(rt.data), "questions": len(rows),
                   "wins": dict(Counter(r["winner"] for r in rows))}
        for method in ("graph", "vector", "hybrid"):
            summary[f"mean_{method}_recall_at_5"] = mean(r[f"{method}_recall_at_5"] for r in rows)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps({**summary, "queries": rows}, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(summary, indent=2))
    finally:
        rt.close()


def seed():
    validate()
    sample = Snapshot.load()
    store = Neo4jStore(sample)
    try:
        store.check()
        if hosted():
            index = Pinecone(sample)
            index.connect(seed=True)
            index.seed(MistralEmbeddings())
        store.seed()
        print(f"Verified {len(sample.nodes)} nodes and {len(sample.edges)} links in Neo4j.")
        if hosted():
            print("Verified Pinecone vectors for every synthetic record.")
    finally:
        store.close()


def check():
    print("Profile", "cloud" if hosted() else "local")
    if hosted():
        for name in (*CLOUD_KEYS, *TRACE_KEYS):
            print(name, "set" if setting(name) else "empty")
        print("Graph", "Neo4j Aura" if use_aura() else "local Neo4j")
        print("Langfuse tracing", "enabled" if tracing() else "disabled")
        validate_aura()
        Pinecone(Snapshot.load())
    validate()
    print("Configuration passed. No network requests made.")


def doctor(graph_only=False):
    sample = Snapshot.load()
    if hosted():
        validate_aura()
    store = Neo4jStore(sample)
    try:
        store.check()
        print("Neo4j Aura read passed." if use_aura() else "Local Neo4j read passed.")
    finally:
        store.close()
    if graph_only or not hosted():
        return
    validate()
    request("OpenRouter", "GET", "https://openrouter.ai/api/v1/key",
            headers={"Authorization": "Bearer " + setting("OPENROUTER_API_KEY")})
    print("OpenRouter key accepted.")
    if tracing():
        if not langfuse_client().auth_check():
            raise SetupError("Langfuse authentication failed.")
        print("Langfuse project authentication passed.")
    Pinecone(sample).connect()
    print("Pinecone configuration passed.")
    MistralEmbeddings()(["Test synthetic allocation."])
    print("Mistral embedding shape passed.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["check", "doctor", "graph-check", "seed", "evaluate"])
    parser.add_argument("--output", type=Path, default=Path("reports/latest.json"))
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        if args.command == "evaluate":
            report(args.output)
        elif args.command == "seed":
            seed()
        elif args.command == "check":
            check()
        else:
            doctor(args.command == "graph-check")
    except SetupError as exc:
        raise SystemExit(str(exc)) from None
    except Exception:
        raise SystemExit("Operation failed. Check the profile, provider access and database settings.") from None


if __name__ == "__main__":
    main()
