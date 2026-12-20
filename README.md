<h1><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/banner.png" alt="Alibi"></h1>

Alibi stands for **Al**ternative **I**nterventions by **Bi**section. It is a trajectory diagnostics and falsification tool for failure analysis, system identification and sim-to-real studies in robotics, physical AI and control engineering. 

This repository is maintained by Isabella Sciences.

Alibi locates the first sustained disagreement between a recording and a reference using prefix indexing and bisection, then evaluates candidate interventions over fit and held-out windows. It produces a JSON report and a standalone browser replay, with WebGPU or WebGL 2 for robot replays and optional Foxglove markers for MCAP recordings. 

Alibi includes a Python CLI and library, an MCP server and coding-agent skill, plus adapters for MCAP, LeRobot Parquet, CSV, JSON and paired video with tracked fiducials. It also includes timing-alignment and simulation-timestep studies.

[Open the replay](https://isabella-sciences.github.io/alibi/) · [Watch the film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/panda.mp4) · [Method](https://github.com/isabella-sciences/alibi/blob/main/docs/method.md) · [Bring a recording](https://github.com/isabella-sciences/alibi/blob/main/docs/inputs.md)

[Foxglove](https://github.com/isabella-sciences/alibi/blob/main/docs/agents.md#foxglove-desktop) · [Agent skill](https://github.com/isabella-sciences/alibi/blob/main/docs/agents.md#skill)

![A simulated Panda arm rewinds from contact, then shows alternatives to the observed motion.](https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/replay.gif)

```sh
uvx --from alibi-robotics alibi demo pin-insertion --open
```

Install the coding-agent skill:

```sh
npx skills add isabella-sciences/alibi
```

The [browser replay](https://isabella-sciences.github.io/alibi/) needs no installation. Download [index.html](https://github.com/isabella-sciences/alibi/releases/latest/download/index.html) to use it offline. The `uvx` command installs the `alibi-robotics` distribution from PyPI. Python 3.11 or newer is required. Add `--sweep` to include the intervention sweeps in the generated replay.

## A failure, rewound

In the simulated Panda example, the pin contacts the rim at **1,220 ms**. The first sustained joint mismatch starts at **348 ms**, with two additional samples confirming it at 352 ms.

Alibi tests 64 alternatives from the same saved state. A **240 ms joint-command delay** is the only candidate that passes both the fit and held-out windows. The injected fault is in the candidate grid and the synthetic observation shares the simulator's model. A passing candidate is an explanation consistent with these measurements, not proof of a real-world cause.

In the replay, choose **Swarm** to show the alternatives and **Filter** to reveal those that pass. **Data** opens the signal plot. Drag to orbit, scrub the timeline, or use **Blind test** before looking at the result.

[Panda film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/panda.mp4) · [Vertical film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/panda-vertical.mp4) · [Go2 film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/go2-slip.mp4)

## What changes the result?

![Two simulated insertion trials with 98 ms and 100 ms command delays and a 30 mm target.](https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/threshold.jpg)

At a 2 ms integration step, delays of 98 and 100 ms both produce impacts that round to **834 N**. Only the 98 ms trial reaches the chosen **30 mm** depth. Halving the simulation step makes both trials fall short.

| Physics step | 98 ms delay | 100 ms delay |
| --- | ---: | ---: |
| 2 ms | 31.99 mm | 29.49 mm |
| 1 ms | 28.57 mm | 24.57 mm |
| 0.5 ms | 25.15 mm | 19.80 mm |
| 0.25 ms | 23.91 mm | 18.04 mm |

The commands remain at 500 Hz. Press **D** in the replay, select **98 ms**, then press **T** to compare the first two integration steps. [Watch the comparison](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/two-milliseconds.mp4) or inspect the [24-run audit](https://github.com/isabella-sciences/alibi/blob/main/docs/timestep.csv). The result depends on the contact model and numerical settings. It is not a hardware timing limit.

## A slipping quadruped

[![A simulated Unitree Go2 slips on a slope as alternative trajectories are compared.](https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/go2-loop.gif)](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/go2-slip.mp4)

On a 20° slope, the simulated Go2's front-right foot load diverges at **300 ms**. By **608 ms**, its body has moved 10 cm farther downhill than the reference. Alibi compares 64 ground-friction settings.

[Open the Go2 replay](https://isabella-sciences.github.io/alibi/#case=9) · [Watch the Go2 film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/go2-slip.mp4)

## Bring your own evidence

| Input | What Alibi compares |
| --- | --- |
| MCAP, CSV, JSON or LeRobot Parquet | Synchronized command and observation channels |
| Trusted MJCF with aligned telemetry | Simulated actuator-delay alternatives |
| Two synchronized videos | Colored fiducial tracks in pixels |
| Included examples | Panda, Go2, Cartesian cases and five recorded LeRobot excerpts |

From a checkout:

```sh
uv run alibi examples/slip.mcap --sweep --open
uv run alibi demo shifted-socket --open
uv run alibi demo list
```

Each run writes `index.html` and `report.json`. An MCAP with a mismatch also produces a separate Foxglove marker recording. The input stays untouched. The replay contains telemetry, so share it only with people who may see the source data.

The **Blocked slot** example has twelve compatible offsets, including offsets in opposite directions. A separate measurement of the socket position can distinguish them. The [method](https://github.com/isabella-sciences/alibi/blob/main/docs/method.md) also documents a masked fault that the available channels cannot reveal.

## One dataset, 50 episodes

In every episode of the [LeRobot pick-and-place dataset](https://huggingface.co/datasets/lerobot/svla_so101_pickplace), state at frame i matched action at i − 4 best among shifts from zero to eight. Median RMS dropped from 5.50 to 1.57 logged units. The result describes alignment. Controller response and logging can both contribute.

![RMS error across nine frame shifts, with 50 episode curves and their median.](https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/lag.svg)

[Study and cross-check](https://github.com/isabella-sciences/alibi/blob/main/docs/study.md) · [Episode results](https://github.com/isabella-sciences/alibi/blob/main/docs/episodes.csv) · [Simulation regressions](https://github.com/isabella-sciences/alibi/blob/main/docs/benchmark.csv)

## Build and contribute

```sh
uv sync --locked --all-extras
uv run --locked --all-extras pytest -q
```

The solver runs on CPU. The robot viewer uses WebGPU or WebGL 2 and falls back to plots. Custom models and generic recordings use plots. Optional extras cover LeRobot, ROS 2, video and MCP.

[Input contracts](https://github.com/isabella-sciences/alibi/blob/main/docs/inputs.md) · [MCP and skill](https://github.com/isabella-sciences/alibi/blob/main/docs/agents.md) · [Reproduce the media](https://github.com/isabella-sciences/alibi/blob/main/docs/development.md) · [Contributing](https://github.com/isabella-sciences/alibi/blob/main/CONTRIBUTING.md) · [Citation](https://github.com/isabella-sciences/alibi/blob/main/CITATION.cff)

Original code is [MIT](https://github.com/isabella-sciences/alibi/blob/main/LICENSE). Adapted [MuJoCo Menagerie models](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/NOTICE) retain [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/panda/LICENSE) and [BSD 3-Clause](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/go2/LICENSE). The [LeRobot excerpts](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/NOTICE) retain [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/LICENSE-2.0.txt).
