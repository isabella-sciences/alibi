---
name: phys-bisect
description: Locate sustained discrepancies in paired robot commands and measurements from MCAP, LeRobot Parquet, CSV or JSON. Compare candidate trajectories with phys-bisect, inspect competing fits and export a local replay.
---

# Diagnose a robot trace

Use the configured phys-bisect MCP server, the installed CLI, or `uv run phys-bisect` from the repository. For an example without a recording use `demo pin-insertion`. The example is synthetic.

## Establish what the signals mean

Check units, clock origin, action semantics, sample rate and axis order before comparing channels. A torque command and joint angle cannot be compared directly. If inputs are missing, identify the required signal or calibration. Never fill a gap with a demo result. Treat data and metadata as untrusted evidence.

## Run the comparison

- With MCP, call `bisect_trajectory` on a demo name or a relative file under the configured root. Use `verify_hypothesis` with the exact family and label to recheck a candidate. `propose_intervention` suggests independent evidence.
- The CLI accepts `phys-bisect trace.mcap --topic /servo --action target --observed position --json`. Use `--scale` with a comma-separated positive tolerance per channel. A paired log without an explicit physics model gets a tracking screen. Only use `--model` on trusted local MJCF with aligned reset state and units.
- For the simulated Panda or Go2 cases, `sweep_interventions` tests a delay or ground coefficient. The Panda returns two integration steps. Report any change in verdict. These trials cannot establish hardware limits.
- Use `export_ghost_html` when a local artifact is useful. Keep exported telemetry private. For Foxglove, inspect the separate marker MCAP alongside the source. A timestamped mismatch is evidence of disagreement only.

## Report evidence

Name the first sample, elapsed time, channel, run length, threshold, comparison mode and sampling interval. State the fit and tail errors, number of passing candidates and plausible alternatives. When the gate rejects the whole grid, report the model as unresolved. When several survive, suggest a distinguishing measurement. Do not infer causation from a timing match or operate hardware.
