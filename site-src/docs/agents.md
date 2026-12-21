# Agent integration

## Skill

Point your skill manager at [skills/alibi](https://github.com/isabella-sciences/alibi/blob/main/skills/alibi). In a checkout with the skills CLI available you can use `npx skills add . --skill alibi`. The skill describes signal validation and evidence reporting. It assumes the package, checkout or MCP server is accessible. The Claude plugin manifest also references the same skill.

Try asking an agent to compare `examples/jam.mcap` with `shifted-socket` and explain why one trace has multiple plausible fits. Ask for a measurement that could distinguish the alternatives.

## Stdio server

```sh
uv run --extra agent alibi mcp --root ./examples
```

For a client that accepts JSON, replace the two paths with absolute local paths.

```json
{
  "mcpServers": {
    "alibi": {
      "command": "uv",
      "args": ["--directory", "/path/to/alibi", "run", "--extra", "agent", "alibi", "mcp", "--root", "/path/to/recordings"]
    }
  }
}
```

For a Codex-style TOML configuration, use the same command and arguments under `[mcp_servers.alibi]`. Add `--extra lerobot` or `--extra ros2` before the executable name for the corresponding input format.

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

[Foxglove Local MCP](https://docs.foxglove.dev/docs/agents/mcp-server) is a separate server. Use Desktop's Connect flow in a supported client. For direct discovery, supply `FOXGLOVE_MCP_TOKEN` to the CLI process using your local secret manager, then run `uv run --extra agent alibi foxglove`. This requests the local tool catalog at `http://127.0.0.1:7333/mcp`. It invokes no tool and does not copy an authentication file. Never commit a token.

Use Foxglove to inspect the recording and choose a synchronized topic. Give Alibi the local MCAP path and field mapping. The returned sidecar is an ordinary MCAP file. The local discovery client does not stream the live Foxglove tab or write remote events.

## What an agent should and should not do with this

The skill exists because a language model with a diagnostic tool will otherwise narrate a cause. The contract it enforces is narrow.

**Report, per result:** the first sample index and its elapsed time, the channel that contributed most at the onset, the run length and threshold used, the comparison mode, the sampling interval, the fit and tail errors, the number of passing candidates, and the plausible alternatives by name.

**Never:** state or imply a physical cause from a timing match, fill a missing signal with a demo result, operate hardware, or present a synthetic case as evidence about a real robot.

**Tool behaviour worth knowing before you wire it up.** `bisect_trajectory` accepts a bundled case name or a relative path under the server root. `verify_hypothesis` needs the exact family and label from the grid, so it is a recheck rather than a search. `propose_intervention` returns a measurement suggestion based on the surviving families, which is the honest next step when several candidates fit. `sweep_interventions` takes a J1 delay in ms or a Go2 coefficient and returns both integration steps for the Panda, so the change in depth is visible as a sensitivity result. `export_ghost_html` writes a replay and report under the configured root.

**Failure modes.** A path outside the root is refused rather than resolved. An unsupported format returns an error naming the supported ones. A missing channel returns an error naming the channel, not a zero-filled column. The server does not fetch from the Hub, load arbitrary MJCF, or talk to hardware, so a request that needs any of those has to happen outside it.
