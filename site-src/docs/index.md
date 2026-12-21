# Alibi

**Git bisect for robots.** Alibi compares a recording to a reference, finds the first sustained disagreement, and tests candidate explanations against the observed trajectory. The result is a JSON report and a single offline HTML replay.

[Alibi homepage](https://isabella-sciences.github.io/alibi/) · [Interactive replay](https://isabella-sciences.github.io/alibi/replay/)

Alibi is maintained by [Isabella Sciences](https://www.isabellasciences.com/). The source is [MIT licensed](https://github.com/isabella-sciences/alibi/blob/main/LICENSE). The version on PyPI is `alibi-robotics`, the import name is `alibi_robotics`, and the command is `alibi`.

## What problem this solves

In the Panda example, contact starts at 1,220 ms, but joint motion first diverges at 348 ms. Alibi locates that earlier onset and evaluates which of the tested interventions fit both the early and later parts of the recording. Each result is specific to the model, candidate grid and error tolerances used. [Panda experiment and decision rule](method.md#panda-insertion)

## Install

```sh
uvx --from alibi-robotics alibi demo pin-insertion --open
```

This runs the bundled Panda case and opens the replay. Analysis runs on the CPU. The viewer uses WebGPU or WebGL 2 and falls back to plots. Use Python 3.11 or newer and [uv](https://docs.astral.sh/uv/getting-started/installation/). For coding agents, follow the [skill and MCP setup](agents.md).

## Bring your own recording

```sh
uvx --from alibi-robotics alibi recording.mcap \
  --topic /servo --action target --observed position \
  --scale 0.01 --open
```

Three things have to be true before that command means anything. The action and the observation have to describe the same quantity in the same units, so a torque command cannot be compared with a joint angle. The scale has to be a tolerance you are willing to defend, in those units. And the timestamps have to be the timing you intend to compare, because Alibi reads MCAP log time and a recording that stamps messages at receipt rather than at sample time will produce a lag that belongs to your middleware.

Results are written to `replays/<timestamp>/` by default. Use `--out PATH` to choose a fresh directory.

Accepted inputs, in the order most people arrive: MCAP from ROS 2 or Foxglove, LeRobot v3 Parquet, CSV or JSON with synchronized columns, two synchronized videos, and a local MuJoCo MJCF with aligned telemetry. [Inputs](inputs.md) has the exact flags for each.

## What a run gives you

| Output | Contents |
| --- | --- |
| `index.html` | Standalone interactive replay, including the trajectory data |
| `report.json` | Onset, search probes, candidate scores and per-channel errors |
| `marker.mcap` | For an MCAP with a detected mismatch, a timestamped marker for Foxglove |

A replay contains telemetry, so treat it like the source data when you share it. The HTML file has no external dependencies and works offline.

## How a verdict is reached

1. **Normalise and compare.** Every channel is divided by its scale, and a sample counts as a mismatch when the largest normalised residual passes four.
2. **Find the onset.** A single spike must not start a hunt, so a mismatch has to hold for three consecutive samples before it counts as a run. A prefix index turns "has a complete run happened by this sample" into a monotone predicate, and bisection finds the first one. The probes are recorded, so you can see which prefixes would have raised an alarm.
3. **Test alternatives.** In the robot fixtures, each candidate starts from a common physics state. With the default gates, a candidate passes when its fit and held-out error are each at most 2 and its fit is under 80 percent of the nominal fit. A generic paired recording instead tests shifts and first-order responses.
4. **Say what survived.** One survivor is *compatible*. Several are *ambiguous*. None is *unresolved*. No sustained mismatch at all is *within tolerance*. Fewer than ten samples left after the onset is *insufficient tail*.

The search itself is cheap: residuals and prefix flags cost O(NC) for N samples and C channels, and bisection costs O(log N) probes. What costs time is reading the recording and running the nominal simulation.

## What it will not tell you

A passing candidate is consistent with the recording under the selected model, grid and tolerances. It is not a physical cause. The held-out window comes from the same recording, so it shares history and noise assumptions with the fit window, and it is a consistency check rather than an independent test. Several candidates can pass at once: a five millimetre socket shift admits twelve offsets. A second change can hide behind a first one when the measured channels cannot see it: a delay plus a masked socket shift reads as a delay alone. A fault that sits between two grid points produces an unresolved result rather than the nearest neighbour. Simulation numbers move with the integration step, so a boundary reported at one step is not a hardware limit. The gates are engineering tolerances, not p-values.

## Where the evidence lives

- [Method](method.md): the fixtures, the residual, the onset search, the decision rule, the numerical sensitivity and the masked-fault regression.
- [Validation](study.md): 11,939 rows across 50 LeRobot episodes, what a four-frame shift does and does not mean, and a second recording pipeline.
- [Results](results.md): the ten regression cases, the 24-run integration-step audit, the LeRobot episode table and the sweep boundaries, each linking the raw CSV.
- [Inputs](inputs.md): every accepted format, the flags that matter, and how to check a mapping before trusting it.
- [Agents](agents.md): the skill, the four MCP tools, the stdio server and the Foxglove sidecar.
- [Development](development.md): reproducing the media, the models and the films.
