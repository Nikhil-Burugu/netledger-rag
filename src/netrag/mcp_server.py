"""Optional MCP access to read-only investigation tools."""
from mcp.server.fastmcp import FastMCP

from .runtime import runtime, snapshot

mcp = FastMCP("netledger-intelligence")


@mcp.tool()
def investigate(question: str) -> dict:
    """Retrieve evidence for a network investigation."""
    return runtime().investigate(question[:2000])


@mcp.tool()
def ip_ownership(address: str) -> dict:
    """Find the most specific recorded block, owner and site."""
    store = snapshot()
    blocks = store.containing(address)
    if not blocks:
        return {"block": None, "owners": [], "sites": []}
    key = blocks[0]["id"]
    return {"block": blocks[0], "owners": store.related(key, "OWNED_BY"),
            "sites": store.related(key, "IN_SITE")}


@mcp.tool()
def documented_path(source: str, destination: str) -> dict:
    """Return the documented path between two IPs, when available."""
    return {"path": snapshot().endpoint_path(source, destination), "live_verified": False}


@mcp.tool()
def allocation_discrepancies() -> dict:
    """Find observed ranges without an exact planned match."""
    return {"differences": snapshot().discrepancies()}


@mcp.tool()
def block_changes(block_id: str) -> dict:
    """Retrieve recorded changes for a block ID."""
    return {"changes": snapshot().changes(block_id)}


if __name__ == "__main__":
    try:
        mcp.run()
    finally:
        if runtime.cache_info().currsize:
            runtime().close()
