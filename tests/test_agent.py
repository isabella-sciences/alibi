import asyncio
import os
import sys
from pathlib import Path

import pytest

mcp = pytest.importorskip("mcp")
stdio_client = pytest.importorskip("mcp.client.stdio").stdio_client


def test_stdio(tmp_path):
    async def check():
        params = mcp.StdioServerParameters(
            command=sys.executable,
            args=["-m", "alibi_robotics", "mcp", "--root", str(tmp_path)],
            env=dict(os.environ),
        )
        async with stdio_client(params) as streams, mcp.ClientSession(*streams) as s:
            await s.initialize()
            assert len((await s.list_tools()).tools) == 5
            result = await s.call_tool("bisect_trajectory", {})
            assert result.structuredContent["survivors"] == 1
            result = await s.call_tool(
                "verify_hypothesis", {"family": "J1 delay", "label": "240 ms"}
            )
            assert result.structuredContent["candidate"]["passed"]
            result = await s.call_tool("propose_intervention", {"source": "shifted-socket"})
            assert result.structuredContent["status"] == "ambiguous"
            result = await s.call_tool(
                "sweep_interventions", {"source": "go2-slip", "parameter": 0.37}
            )
            assert result.structuredContent["results"][0]["selected"]["outcome"] == "WITHIN 10 CM"
            result = await s.call_tool("export_ghost_html", {})
            assert Path(result.structuredContent["replay"]).is_file()
            result = await s.call_tool("bisect_trajectory", {"source": "../other.json"})
            assert result.isError

    asyncio.run(check())
