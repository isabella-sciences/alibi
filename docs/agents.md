# Agent integration

## Skill

Point your skill manager at [skills/phys-bisect](../skills/phys-bisect). In a checkout with the skills CLI available you can use `npx skills add . --skill phys-bisect`. The skill describes signal validation and evidence reporting. It assumes the package, checkout or MCP server is accessible. The Claude plugin manifest also references the same skill.

Try asking an agent to compare `examples/jam.mcap` with `shifted-socket` and explain why one trace has multiple plausible fits. Ask for a measurement that could distinguish the alternatives.

## Stdio server

```sh
uv run --extra agent phys-bisect mcp --root ./examples
```

For a client that accepts JSON, replace the two paths with absolute local paths.

```json
{
  "mcpServers": {
    "phys-bisect": {
      "command": "uv",
      "args": ["--directory", "/path/to/phys-bisect", "run", "--extra", "agent", "phys-bisect", "mcp", "--root", "/path/to/recordings"]
    }
  }
}
```

For a Codex-style TOML configuration, use the same command and arguments under `[mcp_servers.phys-bisect]`. Add `--extra lerobot` or `--extra ros2` before the executable name for the corresponding input format.

| Tool | Result |
| --- | --- |
| `bisect_trajectory` | Structured report for a bundled case or relative file |
| `verify_hypothesis` | Recomputed result for an exact family and label from the grid |
| `propose_intervention` | A suggested independent measurement based on the surviving families |
| `sweep_interventions` | Simulated outcomes and transitions for a selected J1 delay in ms or Go2 coefficient |
| `export_ghost_html` | Local path to a new replay and report under the configured root. Pass `sweep=true` to include the robot sweeps. |

Try `sweep_interventions` with `source="pin-insertion"` and `parameter=98`. It returns both integration steps. Report the change in depth as a sensitivity result. With `source="go2-slip"`, choose a coefficient such as `0.37`.

The MCP server accepts regular MCAP, CSV, JSON and Parquet files beneath its root. Choose a dedicated directory. It does not expose Hub downloads, arbitrary MJCF loading or hardware commands. The agent client can still transmit tool results to its model provider. Consider that before selecting a sensitive recording.

## Foxglove Desktop

[Foxglove Local MCP](https://docs.foxglove.dev/docs/agents/mcp-server) is a separate server. Use Desktop's Connect flow in a supported client. For direct discovery, supply `FOXGLOVE_MCP_TOKEN` to the CLI process using your local secret manager, then run `uv run --extra agent phys-bisect foxglove`. This requests the local tool catalog at `http://127.0.0.1:7333/mcp`. It invokes no tool and does not copy an authentication file. Never commit a token.

Use Foxglove to inspect the recording and choose a synchronized topic. Give phys-bisect the local MCAP path and field mapping. The returned sidecar is an ordinary MCAP file. The local discovery client does not stream the live Foxglove tab or write remote events.
