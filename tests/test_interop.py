"""Exercise MCP through its stdio protocol using only the in-memory demo."""
import os
import sys
from unittest import IsolatedAsyncioTestCase

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


class InteropTests(IsolatedAsyncioTestCase):
    async def test_tools(self):
        params = StdioServerParameters(
            command=sys.executable, args=["-m", "netrag.mcp_server"],
            env={"PYTHONPATH": os.environ.get("PYTHONPATH", "src"),
                 "RAG_PROFILE": "local", "RAG_BACKEND": "memory"})
        async with stdio_client(params) as (reader, writer):
            async with ClientSession(reader, writer) as session:
                await session.initialize()
                tools = await session.list_tools()
                self.assertEqual({tool.name for tool in tools.tools},
                                 {"ip_ownership", "documented_path", "investigate",
                                  "allocation_discrepancies", "block_changes"})
                for name, args, expected in [
                        ("ip_ownership", {"address": "172.20.4.37"}, "Branch Network Ops"),
                        ("documented_path", {"source": "172.20.4.37", "destination": "10.80.6.20"},
                         "WAN-HUB-01"),
                        ("block_changes", {"block_id": "dst"}, "Commit 103"),
                        ("allocation_discrepancies", {}, "10.80.7.0/24"),
                        ("investigate", {"question": "Who owns 172.20.4.37?"}, "answer_source")]:
                    result = await session.call_tool(name, args)
                    self.assertFalse(result.isError, name)
                    self.assertIn(expected, result.content[0].text)
