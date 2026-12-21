<h1 align="center"><a href="https://isabella-sciences.github.io/alibi/"><img src="https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/banner.png" width="100%" alt="Alibi"></a></h1>

<p align="center"><strong>Git bisect for robots.</strong> Find where your robot went wrong and test why.</p>

<p align="center">
  <a href="https://isabella-sciences.github.io/alibi/replay/#case=1">Open replay</a> ·
  <a href="https://github.com/isabella-sciences/alibi#getting-started">Getting started</a> ·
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

1. **Locate the onset.** By default, at least one channel must exceed four error scales at each of three consecutive samples. Alibi indexes whether each prefix contains a complete run, then bisects that index. A later recovery cannot hide an earlier mismatch.
2. **Replay the alternatives.** The robot examples restart from a common simulation state and change one setting per trial. With paired signals alone, Alibi tests time shifts and first-order responses.
3. **Check the prediction.** Alibi ranks candidates on the first 60% of samples from onset and checks the remaining 40% separately. Both errors must pass the thresholds, and the fit must improve on the reference.

A single passing candidate is **compatible**. Several make the result **ambiguous**. If none pass, the result is **unresolved**. The held-out samples come from the same run. Test a proposed physical cause on an independent recording.

Building the index takes O(NC) work for N samples and C channels. Bisection takes O(log N) probes. Reading the log and running the simulations are separate costs.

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
- Alibi bisects the mismatch onset, tests a finite grid on two windows and preserves the rejected trajectories. In the [blocked-slot example](https://isabella-sciences.github.io/alibi/replay/#case=2), twelve offsets pass, including shifts to opposite sides of the slot.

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

[Contributing](https://github.com/isabella-sciences/alibi/blob/main/CONTRIBUTING.md) · [Reproduce the experiments](https://isabella-sciences.github.io/alibi/docs/development/) · [Issues](https://github.com/isabella-sciences/alibi/issues) · [Citation](https://github.com/isabella-sciences/alibi/blob/main/CITATION.cff) · [Credits](https://isabella-sciences.github.io/alibi/docs/credits/)

Original code is [MIT licensed](https://github.com/isabella-sciences/alibi/blob/main/LICENSE). The [MuJoCo Menagerie models](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/NOTICE) retain their [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/panda/LICENSE) and [BSD 3-Clause](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/go2/LICENSE) licenses. The [LeRobot excerpts](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/NOTICE) retain [Apache 2.0](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/LICENSE-2.0.txt).
