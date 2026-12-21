<h1 align="center"><a href="https://isabella-sciences.github.io/alibi/"><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/banner.png?v=a3323f54" width="100%" alt="Alibi"></a></h1>

<p align="center"><strong>Git bisect for robots.</strong> Find where your robot went wrong and test why.</p>

<p align="center">
  <a href="https://isabella-sciences.github.io/alibi/replay/#case=1">Open replay</a> ·
  <a href="https://github.com/isabella-sciences/alibi#getting-started">Getting started</a> ·
  <a href="https://github.com/isabella-sciences/alibi#how-it-works">Method</a> ·
  <a href="https://isabella-sciences.github.io/alibi/docs/">Docs</a> ·
  <a href="https://isabella-sciences.github.io/alibi/docs/results/">Results</a> ·
  <a href="https://pypi.org/project/alibi-robotics/">PyPI</a>
</p>

Alibi (**Al**ternative **I**nterventions by **Bi**section) finds the first sustained mismatch between a robot recording and a reference trajectory. It tests which changes reproduce the motion and saves every candidate in an interactive, offline replay. [Isabella Sciences, Inc.](https://www.isabellasciences.com/) maintains Alibi.

<a href="https://isabella-sciences.github.io/alibi/replay/#case=1"><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/replay.gif" width="100%" alt="The simulated Panda arm hits the rim. The replay rewinds to the first mismatch and overlays 64 alternative trajectories."></a>

**Panda insertion.** The pin hits the rim at 1,220 ms. Joint 1 first deviates from its reference at 348 ms, **872 ms before contact**. Of 64 changes tested from the same saved state, only a 240 ms command delay fits both parts of this simulated run.

[Compare the delays](https://isabella-sciences.github.io/alibi/#method) · [Watch the film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/panda.mp4) · [Inspect the model](https://isabella-sciences.github.io/alibi/docs/method/#panda-insertion)

## Getting started

Run the Panda example with [uv](https://docs.astral.sh/uv/getting-started/installation/) and Python 3.11 or newer.

```sh
uvx --from alibi-robotics alibi demo pin-insertion --open
```

To install the [coding-agent skill](https://isabella-sciences.github.io/alibi/docs/agents/#skill), run

```sh
npx skills add isabella-sciences/alibi
```

In the replay, select **Swarm** to overlay the alternatives and **Filter** to keep only those that pass. **Data** shows the signals. Add `--sweep` to explore how changing the delay affects insertion depth.

### Inspect a recording

Install the CLI in a Python environment.

```sh
pip install alibi-robotics
```

[Download the examples](https://isabella-sciences.github.io/alibi/assets/alibi-examples.zip) and unzip them. From that directory, run

```sh
alibi jam.mcap --open
```

For a recording of your own, map the fields on a synchronized topic. This example compares a position target with the measured position.

```sh
alibi recording.mcap --topic /servo --action target --observed position --scale 0.01 --open
```

Use the same coordinates and units for both channels. Set `--scale` to a meaningful error scale in those units. Alibi reads MCAP log time, so a delay in the logger can look like a delay in the robot.

| File in `replays/<timestamp>/` | Contents |
| --- | --- |
| `index.html` | Standalone replay with the recorded and predicted trajectories |
| `report.json` | Onset, bisection probes, candidate scores and per-channel errors |
| `marker.mcap` | Separate Foxglove marker when an MCAP recording has a sustained mismatch |

Alibi leaves the source file unchanged. Review the embedded telemetry before sharing a replay.

[Input guide](https://isabella-sciences.github.io/alibi/docs/inputs/) · [LeRobot Parquet](https://isabella-sciences.github.io/alibi/docs/inputs/#lerobot-v3) · [CSV and JSON](https://isabella-sciences.github.io/alibi/docs/inputs/#csv-and-json) · [Paired video](https://isabella-sciences.github.io/alibi/docs/inputs/#paired-video) · [Custom MuJoCo models](https://isabella-sciences.github.io/alibi/docs/inputs/#a-calibrated-mujoco-model)

## How it works

### Find the first sustained mismatch

A joint can lag its command and catch up before the recording ends. Binary search can miss that excursion if it checks only the error at the midpoint. Alibi asks **whether a sustained mismatch has occurred anywhere up to that sample**. Once true, the answer stays true even if the joint recovers.

At sample $t$ on channel $c$, Alibi subtracts the prediction $\hat{y}$ from the measurement $y$ and divides by a channel scale $s_c$ in the same units. The intervention is $h$, with $h=0$ for the reference trajectory.

$$
r_{t,c}(h) = \frac{y_{t,c} - \hat{y}_{t,c}(h)}{s_c}
$$

The Panda example uses scales of 0.00018 rad for each arm joint, 80 µm for each tip coordinate and 0.18 N for the contact load. This lets a single threshold apply across sensors.

By default, the largest absolute reference residual must exceed 4 for three consecutive samples. The [search routine](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/engine.py) uses cumulative counts to find complete runs, then records whether each prefix contains one. Building this index from $N$ samples and $C$ channels takes $O(NC)$ work, including the residuals. Finding the first qualifying prefix takes $O(\log N)$ probes.

In `jam.mcap`, the largest absolute residuals at 348, 350 and 352 ms are **5.74, 4.62 and 6.57**. The third sample confirms the run. Alibi marks its start at **348 ms**.

### Score the alternatives

The robot examples restore a common MuJoCo state and vary one setting per trial. For paired signals without a model, Alibi tests time shifts and first-order responses. It scores each candidate by the root mean square of the normalized residuals across all $C$ channels and samples in window $W$.

$$
E_W(h) = \sqrt{\frac{1}{|W|C}\sum_{t \in W}\sum_{c=1}^{C} r_{t,c}(h)^2}
$$

Alibi ranks candidates by error on the first 60% of samples from onset. It reserves the remaining 40% for a held-out check. By default, **both scores must be at most 2**, and the fit error must be **less than 80%** of the reference fit error.

### Worked example · Panda insertion

Each of the 64 trials starts from the state saved at 300 ms. The first 496 samples from onset form the fit window. The remaining 331 samples start at 1,340 ms. Three adjacent settings in the J1 delay grid show how sharply the error changes around 240 ms.

| J1 command delay | Fit RMS | Held-out RMS | Result |
| ---: | ---: | ---: | :--- |
| 200 ms | 198.536 | 85.919 | Rejected |
| **240 ms** | **0.991** | **1.010** | **Compatible** |
| 280 ms | 199.955 | 138.491 | Rejected |

<details>
<summary><strong>Reproduce the table in Python</strong></summary>

Run this from the unpacked [examples directory](https://isabella-sciences.github.io/alibi/assets/alibi-examples.zip) with `alibi-robotics` installed.

```python
from pathlib import Path

from alibi_robotics.io import load
from alibi_robotics.physics import analyze

report, _ = analyze(load(Path("jam.mcap")))
delays = {b["label"]: b for b in report["branches"] if b["family"] == "J1 delay"}

for label in ("200 ms", "240 ms", "280 ms"):
    row = delays[label]
    print(f"{label}  {row['fit']:8.3f}  {row['test']:8.3f}  {row['passed']}")
```

The two scores are dimensionless. Each branch also stores `rmse`, the held-out error per channel in the original sensor units.

</details>

Alibi reports **compatible** for one passing candidate, **ambiguous** for several and **unresolved** for none. The held-out samples still come from the same run. Check a proposed physical cause against an independent recording.

In the [blocked-slot experiment](https://isabella-sciences.github.io/alibi/replay/#case=2), twelve socket offsets pass, including shifts in opposite directions. The recorded motion alone cannot tell you which way to move the socket.

[Decision rule](https://isabella-sciences.github.io/alibi/docs/method/#decision-rule) · [Regression cases](https://isabella-sciences.github.io/alibi/docs/results/#regression-cases) · [LeRobot alignment study](https://isabella-sciences.github.io/alibi/docs/study/)

## Go2 on a slope

<a href="https://isabella-sciences.github.io/alibi/replay/#case=9"><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/go2-loop.gif" width="100%" alt="A simulated Unitree Go2 slips on a 20-degree slope as the replay compares 64 ground friction settings."></a>

The front-right foot load diverges at **300 ms**. By **608 ms**, Go2 has moved more than 10 cm farther downhill than the reference. The experiment varies ground friction across 64 values while holding the stance commands fixed.

```sh
alibi demo go2-slip --sweep --open
```

[Open the friction sweep](https://isabella-sciences.github.io/alibi/replay/#case=9&sweep=0.37) · [Watch the film](https://github.com/isabella-sciences/alibi/releases/download/v0.3.0/go2-slip.mp4) · [Read the experiment](https://isabella-sciences.github.io/alibi/docs/method/#go2-stance)

## Foxglove and agents

<a href="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/foxglove-panda-onset.png"><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/foxglove.webp" width="100%" alt="Foxglove Desktop paused at the 348 ms marker on the Panda joint position plot."></a>

Open `jam.mcap` and `marker.mcap` together in [Foxglove Desktop](https://docs.foxglove.dev/docs/visualization/connecting/local-data). Plot `/phys/trace.action[0]` and `/phys/trace.observed[0]`. In the Log panel, select `/alibi/event` and click the entry at **348 ms**.

<details>
<summary><strong>Connect Codex to Foxglove Local MCP</strong></summary>

Enable the [Local MCP server](https://docs.foxglove.dev/docs/agents/mcp-server) under **Settings → Personal → Agents & MCP** in Foxglove Desktop. Local files and Local MCP require a developer seat.

```toml
# Set FOXGLOVE_MCP_TOKEN in the Codex process environment.
# Use the token from Foxglove's Agents & MCP settings.
# Add these lines to ~/.codex/config.toml, then restart Codex.
[mcp_servers.foxglove_local]
url = "http://127.0.0.1:7333/mcp"
bearer_token_env_var = "FOXGLOVE_MCP_TOKEN"
```

</details>

For trajectory analysis and replay export, run the [Alibi MCP server](https://isabella-sciences.github.io/alibi/docs/agents/#stdio-server) with an existing directory of recordings.

```sh
uvx --from "alibi-robotics[agent]" alibi mcp --root ./recordings
```

## FAQ

<details>
<summary><strong>How does Alibi compare with Foxglove, Rerun and mujoco.sysid?</strong></summary>

- [Foxglove](https://docs.foxglove.dev/docs/visualization) puts logs and plots on a shared timeline. Alibi adds a timestamped marker.
- [Rerun](https://rerun.com/docs/getting-started/how-does-rerun-work) records and visualizes multimodal data across time.
- [MuJoCo system identification](https://github.com/google-deepmind/mujoco/blob/main/python/mujoco/sysid/README.md) optimizes continuous parameters against sensor measurements.
- Alibi bisects the mismatch onset, tests a finite grid on two windows and preserves the rejected trajectories. When several settings fit, the replay keeps them all for inspection.

</details>

<details>
<summary><strong>How sensitive are the results to the physics timestep?</strong></summary>

With a 98 ms command delay, the simulated Panda reaches 31.99 mm depth at a 2 ms physics step and 28.57 mm at a 1 ms step. That changes whether it reaches the 30 mm target. Treat this threshold as specific to the model and solver settings. [Numerical sensitivity](https://isabella-sciences.github.io/alibi/docs/method/#numerical-sensitivity) · [24-run audit](https://github.com/isabella-sciences/alibi/blob/main/docs/timestep.csv)

</details>

<details>
<summary><strong>Do I need a GPU or a running service?</strong></summary>

Analysis runs on the CPU. The standalone viewer uses WebGPU or WebGL 2 for the robot scenes and falls back to plots. Generic recordings and custom models use plots. You can [download the complete replay](https://github.com/isabella-sciences/alibi/releases/latest/download/index.html) and open it offline.

</details>

## Development

```sh
uv sync --locked --all-extras
uv run --locked --all-extras pytest -q
```

[Contributing](https://github.com/isabella-sciences/alibi/blob/main/CONTRIBUTING.md) · [Reproduce the experiments](https://isabella-sciences.github.io/alibi/docs/development/) · [Issues](https://github.com/isabella-sciences/alibi/issues) · [Citation](https://github.com/isabella-sciences/alibi/blob/main/CITATION.cff) · [Credits](https://isabella-sciences.github.io/alibi/docs/credits/) · [Contributors](https://github.com/isabella-sciences/alibi/blob/main/CONTRIBUTORS.md)

Original code is [MIT licensed](https://github.com/isabella-sciences/alibi/blob/main/LICENSE). The [MuJoCo Menagerie models](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/NOTICE) retain their [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/panda/LICENSE) and [BSD 3-Clause](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/go2/LICENSE) licenses. The [LeRobot excerpts](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/NOTICE) retain [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/LICENSE-2.0.txt).
