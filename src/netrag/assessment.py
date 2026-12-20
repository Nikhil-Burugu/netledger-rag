"""Evaluate the active Week 2 publication, without generating answers or storing private prompts."""
import argparse
import json
import logging
from pathlib import Path
from statistics import mean

from .cli import evaluate
from .config import ROOT, SetupError
from .engine import Snapshot
from .runtime import runtime, shutdown
from .sync import status


def resolve(data, label):
    kind, name = label.split(":", 1)
    matches = [n["id"] for n in data.nodes.values()
               if (kind == n["kind"] and n["name"] == name) or
               (kind == "Change" and n["kind"] == "Commit" and name in n["text"])]
    if len(matches) != 1:
        raise SetupError(f"Expected exactly one record for {label}. Check the demo dataset.")
    return matches[0]


def assess(rt):
    demos = json.loads((ROOT / "data/demos.json").read_text(encoding="utf-8"))
    cases, negatives = [], []
    for case in demos:
        if case["gold"]:
            cases.append({**case, "gold": [resolve(rt.data, label) for label in case["gold"]]})
        else:
            answer = rt.data.investigate(case["question"])
            if not answer["abstain"] or answer["evidence"]:
                raise SetupError("Unexpected evidence for an unknown IP.")
            negatives.append(case["question"])
    data = Snapshot({**rt.data.data, "questions": cases})
    index = rt.vector_index()
    rows = evaluate(data, rt.embed, index.search if index else None)
    for case, row in zip(cases, rows, strict=True):
        direct = data.investigate(case["question"])
        if direct["abstain"] or (not direct["evidence"] and not row["graph"]):
            raise SetupError("The live workflow abstained on " + case["label"])
        row["label"] = case["label"]
        row["direct"] = [n["id"] for n in direct["evidence"]]
        row["context_missing"] = sorted(set(row["hybrid_missing"]) - set(row["direct"]))
    summary = {**rt.health(), "positive_cases": len(rows), "verified_abstentions": negatives,
               "complete_contexts": sum(not row["context_missing"] for row in rows)}
    for method in ("graph", "vector", "hybrid"):
        summary["mean_" + method + "_recall_at_5"] = round(mean(
            row[method + "_recall_at_5"] for row in rows), 4)
    return {**summary, "queries": rows}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    try:
        if status()["stale"]:
            raise SetupError("Wait for synchronization before evaluating.")
        rt = runtime()
        report = assess(rt)
        if status()["stale"] or rt.version != runtime().version:
            raise SetupError("The publication changed. Rerun this evaluation.")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps({k: v for k, v in report.items() if k != "queries"}))
        for row in report["queries"]:
            if row["hybrid_missing"]:
                print(row["label"], "outside top five", row["hybrid_missing"],
                      "missing from context", row["context_missing"])
    except SetupError as exc:
        raise SystemExit(str(exc)) from None
    finally:
        shutdown()


if __name__ == "__main__":
    main()
