"""Read-only FastAPI service."""
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field

from .config import SetupError
from .runtime import runtime, snapshot


@asynccontextmanager
async def lifespan(app):
    service = runtime()
    try:
        yield
    finally:
        service.close()
        runtime.cache_clear()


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
    return runtime().health()


@app.post("/investigate")
def investigate(request: Question):
    return runtime().investigate(request.question)


@app.post("/inspect")
def inspect_records(request: Question):
    """Read the loaded graph through deterministic tools without a model or trace."""
    return {"question": request.question, "investigation": snapshot().investigate(request.question),
            "answer_source": "tools"}


@app.post("/path")
def path(request: Endpoints):
    return {"documented_path": snapshot().endpoint_path(request.source, request.destination),
            "live_reachability_verified": False}


@app.get("/ownership/{address}")
def ownership(address: str):
    blocks = snapshot().containing(address)
    if not blocks:
        raise HTTPException(status_code=404, detail="No matching allocation")
    block = blocks[0]
    return {"block": block, "owners": snapshot().related(block["id"], "OWNED_BY"),
            "sites": snapshot().related(block["id"], "IN_SITE")}


@app.get("/discrepancies")
def discrepancies():
    return {"observed_without_exact_plan": snapshot().discrepancies()}


@app.get("/changes/{block_id}")
def changes(block_id: str):
    block = snapshot().nodes.get(block_id)
    if not block or block["kind"] != "Block":
        raise HTTPException(status_code=404, detail="Unknown block ID")
    return {"block": block, "changes": snapshot().changes(block_id)}
