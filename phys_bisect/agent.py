"""Local, workspace-scoped stdio MCP. Never sends commands to a robot."""

import argparse
import asyncio
import os
import tempfile
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .export import save
from .io import RECORDED, TOPIC, load, recorded
from .physics import CASES, analyze, example


def server(root):
    root = Path(root).resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Choose a workspace directory.")
    app = FastMCP("phys-bisect")
    read = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)

    def run(source, topic=TOPIC, action="action", observed=None, episode=0, scale=None):
        if source in RECORDED:
            trace = recorded(source)
        elif source in CASES or source in ("pin-insertion", "go2-slip"):
            trace = example(source)
        else:
            # Only regular files in the configured directory. No remote Hub access or MJCF.
            if ":" in source or source.startswith(("/", "\\")):
                raise ValueError("Use a relative path inside the data directory.")
            p = (root / source).resolve()
            if (
                not p.is_relative_to(root)
                or not p.is_file()
                or p.suffix.lower() not in {".mcap", ".parquet", ".csv", ".json"}
            ):
                raise ValueError("Choose an existing trace file inside the data directory.")
            trace = load(p, topic=topic, action=action, observed=observed, episode=episode)
        return trace, *analyze(trace, scale)

    @app.tool(annotations=read)
    def bisect_trajectory(
        source: str = "pin-insertion",
        topic: str = TOPIC,
        action: str = "action",
        observed: str | None = None,
        episode: int = 0,
        scale: list[float] | None = None,
    ) -> dict[str, object]:
        """Find the first persistent mismatch. Use a demo name or a relative file path."""
        _, r, _ = run(source, topic, action, observed, episode, scale)
        return r

    @app.tool(annotations=read)
    def verify_hypothesis(
        family: str,
        label: str,
        source: str = "pin-insertion",
        topic: str = TOPIC,
        action: str = "action",
        observed: str | None = None,
        episode: int = 0,
        scale: list[float] | None = None,
    ) -> dict[str, object]:
        """Recompute and return the exact named alternative, including both error windows."""
        _, r, _ = run(source, topic, action, observed, episode, scale)
        for row in r["branches"]:
            if row["family"] == family and row["label"] == label:
                return dict(
                    status=r["status"], survivors=r["survivors"], candidate=row, gate=r["gate"]
                )
        raise ValueError("No matching candidate. Use the family and label from bisect_trajectory.")

    @app.tool(annotations=read)
    def propose_intervention(
        source: str = "pin-insertion",
        topic: str = TOPIC,
        action: str = "action",
        observed: str | None = None,
        episode: int = 0,
        scale: list[float] | None = None,
    ) -> dict[str, object]:
        """Suggest an independent observation. No action is performed."""
        _, r, _ = run(source, topic, action, observed, episode, scale)
        suggestions = {
            "J1 delay": "Compare command and drive clocks for joint 1.",
            "Ground friction": "Check an independent surface friction measurement.",
            "X delay": "Compare controller send and driver receipt timestamps on a shared clock.",
            "Socket shift": "Measure the socket center independently of the carriage encoder.",
            "X stiffness": "Check the recorded gain configuration against the controller build.",
            "Moving mass": "Compare the payload inventory with the mass in the model.",
        }
        families = sorted({b["family"] for b in r["branches"] if b["passed"]})
        checks = list(
            dict.fromkeys(
                suggestions.get(k, "Check sensor and command time bases and units.")
                for k in families
            )
        )
        if not checks:
            checks = ["Review baseline calibration and synchronization before widening the grid."]
        return dict(status=r["status"], compatible_families=families, checks=checks)

    @app.tool(annotations=read)
    def sweep_interventions(
        source: str = "pin-insertion", parameter: float | None = None
    ) -> dict[str, object]:
        """Simulate open-loop task outcomes. Select a J1 delay in ms or Go2 friction."""
        from .sweep import add_sweep

        tr, r, a = run(source)
        if tr.rig not in ("panda", "go2"):
            raise ValueError("Choose a Panda or Go2 trace.")
        if parameter is None:
            parameter = 98 if tr.rig == "panda" else 0.14
        add_sweep(tr, r, a)
        results = []
        for sweep in (r["sweep"], r.get("fine_sweep")):
            if sweep is None:
                continue
            selected = next((row for row in sweep["rows"] if row["parameter"] == parameter), None)
            if selected is None:
                raise ValueError(
                    "Choose a 0–240 ms delay in 2 ms steps or friction 0.01–0.64 in 0.01 steps."
                )
            results.append(
                dict(
                    step_ms=sweep["step_ms"],
                    transitions=sweep["transitions"],
                    selected=selected,
                    time_at_max_ms=2 * selected["index"],
                )
            )
        return dict(rig=tr.rig, parameter=r["sweep"]["parameter"], simulation=True, results=results)

    @app.tool(
        annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False)
    )
    def export_ghost_html(
        source: str = "pin-insertion",
        topic: str = TOPIC,
        action: str = "action",
        observed: str | None = None,
        episode: int = 0,
        scale: list[float] | None = None,
        sweep: bool = False,
    ) -> dict[str, object]:
        """Write a standalone replay and report into a new folder under the allowed root."""
        tr, r, a = run(source, topic, action, observed, episode, scale)
        if sweep:
            from .sweep import add_sweep

            add_sweep(tr, r, a)
        dest = Path(tempfile.mkdtemp(prefix="bisect-", dir=root))
        return {"replay": str(save(tr, r, a, dest)), "status": r["status"]}

    return app


def serve(root):
    server(root).run(transport="stdio")


def foxglove():
    """Discover the local Foxglove catalog. Do not invoke any tool or forward credentials."""
    import httpx
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    token = os.environ.get("FOXGLOVE_MCP_TOKEN")
    if not token:
        raise ValueError("Set FOXGLOVE_MCP_TOKEN for this process or use Desktop's Connect flow.")

    async def inspect():
        async with httpx.AsyncClient(
            headers={"Authorization": f"Bearer {token}"},
            timeout=10,
            trust_env=False,
            follow_redirects=False,
        ) as http:
            async with streamable_http_client(
                "http://127.0.0.1:7333/mcp", http_client=http
            ) as streams:
                async with ClientSession(*streams[:2]) as client:
                    await client.initialize()
                    catalog = await client.list_tools()
                    for tool in catalog.tools:
                        label = (
                            "read"
                            if tool.annotations and tool.annotations.readOnlyHint
                            else "other"
                        )
                        print(f"{label:8} {tool.name}")

    try:
        asyncio.run(asyncio.wait_for(inspect(), timeout=15))
    except Exception:  # noqa: BLE001 - avoid printing transport details with credentials
        raise ValueError("Foxglove discovery failed. Check Desktop, local MCP and token.") from None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path.cwd())
    serve(parser.parse_args().root)
