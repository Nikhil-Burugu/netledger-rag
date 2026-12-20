"""Explicit run profiles and the private settings accepted by the demo."""
import os
import re
from pathlib import Path

ROOT = Path(os.environ.get("RAG_ROOT", Path(__file__).resolve().parents[2]))
CLOUD_KEYS = ("MISTRAL_API_KEY", "OPENROUTER_API_KEY", "PINECONE_API_KEY")
TRACE_KEYS = ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL")
AURA_KEYS = ("AURA_URI", "AURA_USER", "AURA_PASSWORD")
MODEL = "mistralai/mistral-small-3.2-24b-instruct"
REGIONS = {f"https://{prefix}cloud.langfuse.com" for prefix in ("", "us.", "jp.", "hipaa.")}


class SetupError(RuntimeError):
    """Safe operator message. Never include a credential or a provider response."""


def setting(name, default=""):
    return os.environ.get(name, "").strip() or default


def enabled(name):
    return setting(name).lower() == "true"


def hosted():
    profile = setting("RAG_PROFILE", "local")
    if profile not in ("local", "cloud"):
        raise SetupError("RAG_PROFILE must be local or cloud.")
    return profile == "cloud"


def tracing():
    return hosted() and enabled("LANGFUSE_TRACING")


def require(*keys):
    missing = [key for key in keys if not setting(key)]
    if missing:
        raise SetupError("Missing .env fields — " + ", ".join(missing))


def validate():
    if not hosted():
        return
    require(*CLOUD_KEYS)
    validate_aura()
    if tracing():
        require(*TRACE_KEYS)
        if setting("LANGFUSE_BASE_URL").rstrip("/") not in REGIONS:
            raise SetupError("Check the Langfuse Cloud region in LANGFUSE_BASE_URL.")


def validate_aura():
    if any(setting(key) for key in AURA_KEYS):
        require(*AURA_KEYS)
        if not re.fullmatch(r"neo4j\+s://[a-zA-Z0-9.-]+\.databases\.neo4j\.io(:7687)?",
                            setting("AURA_URI")):
            raise SetupError("Use the encrypted neo4j+s:// Aura database URI.")
        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", setting("AURA_DATABASE", "neo4j")):
            raise SetupError("Invalid Aura database name.")


def load_secrets():
    # Only the cloud overlay mounts this file. Never import arbitrary environment
    # variables, alternate command paths or auth endpoints from a secrets file.
    path = setting("RAG_SECRETS_FILE")
    if path and hosted():
        from dotenv import dotenv_values
        values = dotenv_values(path, interpolate=False, encoding="utf-8-sig")
        if values.get("NEO4J_URI"):
            if any(values.get(k) for k in AURA_KEYS):
                raise SetupError("Use either AURA fields or the Neo4j download, not both.")
            for dest, src in zip((*AURA_KEYS, "AURA_DATABASE"),
                                 ("NEO4J_URI", "NEO4J_USERNAME", "NEO4J_PASSWORD", "NEO4J_DATABASE")):
                values[dest] = values.get(src)
        for key in (*CLOUD_KEYS, *TRACE_KEYS, *AURA_KEYS, "AURA_DATABASE", "PINECONE_INDEX",
                    "PINECONE_CREATE_INDEX", "OPENROUTER_CHAT_MODEL", "LANGFUSE_TRACING"):
            if values.get(key):
                os.environ.setdefault(key, values[key])


load_secrets()
