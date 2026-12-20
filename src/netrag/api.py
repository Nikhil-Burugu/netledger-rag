"""Investigations and Week 2 synchronization controls."""
import json
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field

from .config import SetupError
from .runtime import runtime, snapshot, shutdown
from .config import ROOT, setting


@asynccontextmanager
async def lifespan(app):
    try:
        yield
    finally:
        shutdown()


app = FastAPI(title="NetLedger Intelligence", version="0.2.0", lifespan=lifespan)


@app.exception_handler(SetupError)
async def provider_error(request, exc):
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.get("/", response_class=HTMLResponse)
def workbench():
    return Path(__file__).with_name("workbench.html").read_text(encoding="utf-8")


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


class Endpoints(BaseModel):
    source: str
    destination: str


@app.get("/health")
def health():
    try:
        return runtime().health()
    except SetupError:
        if setting("SYNC_DSN"):
            return {"status": "syncing", "nodes": 0}
        raise


@app.get("/scenarios")
def scenarios():
    cases = json.loads((ROOT / "data/demos.json").read_text(encoding="utf-8"))
    return [{k: case[k] for k in ("label", "question", "goal")} for case in cases]


@app.get("/sync")
def sync_status():
    from .sync import status
    return status()


@app.post("/sync/{action}")
def sync_action(action: str, request: Request):
    from .sync import enqueue
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415, "Send synchronization actions as JSON.")
    return enqueue(action)


@app.get("/graph")
def graph():
    current = runtime()
    return {"revision": current.revision, "nodes": list(current.data.nodes.values()),
            "edges": current.data.edges}


@app.post("/investigate")
def investigate(request: Question):
    return runtime().investigate(request.question)


@app.post("/inspect")
def inspect_records(request: Question):
    """Read the loaded graph through deterministic tools without a model or trace."""
    current = runtime()
    return {"question": request.question, "investigation": current.data.investigate(request.question),
            "revision": current.revision,
            "answer_source": "tools"}


@app.post("/path")
def path(request: Endpoints):
    return {"documented_path": snapshot().endpoint_path(request.source, request.destination),
            "live_reachability_verified": False}


@app.get("/ownership/{address}")
def ownership(address: str):
    data = snapshot()
    blocks = data.containing(address)
    if not blocks:
        raise HTTPException(status_code=404, detail="No matching allocation")
    block = blocks[0]
    return {"block": block, "owners": data.related(block["id"], "OWNED_BY"),
            "sites": data.related(block["id"], "IN_SITE")}


@app.get("/discrepancies")
def discrepancies():
    return {"observed_without_exact_plan": snapshot().discrepancies()}


@app.get("/changes/{block_id}")
def changes(block_id: str):
    data = snapshot()
    block = data.nodes.get(block_id)
    if not block or block["kind"] != "Block":
        raise HTTPException(status_code=404, detail="Unknown block ID")
    return {"block": block, "changes": data.changes(block_id)}
