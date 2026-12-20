# phys-bisect

[![checks](https://github.com/isabella-sciences/phys-bisect/actions/workflows/check.yml/badge.svg)](https://github.com/isabella-sciences/phys-bisect/actions/workflows/check.yml) [![release](https://img.shields.io/github/v/release/isabella-sciences/phys-bisect)](https://github.com/isabella-sciences/phys-bisect/releases/latest) [![Python](https://img.shields.io/badge/python-3.11%2B-blue)](https://www.python.org/downloads/)

**The pin hits the rim at 1,220 ms. The first joint was already off course at 348 ms.**

[Open the interactive replay](https://isabella-sciences.github.io/phys-bisect/) · [Download the offline replay](https://github.com/isabella-sciences/phys-bisect/releases/latest/download/index.html) · [Method](docs/method.md) · [Bring a recording](docs/inputs.md) · [Agent tools](docs/agents.md)

![A simulated Panda strikes a rim. The arm rewinds, 64 alternatives fan out in red and a single compatible trajectory remains in green.](docs/media/replay.gif)

phys-bisect finds the first sustained disagreement between a robot log and a prediction. It then replays alternative explanations and shows which ones still fit later in the recording.

[Watch Panda · 18 s](https://github.com/isabella-sciences/phys-bisect/releases/download/v0.2.0/panda-18s.mp4) · [Watch Go2 · 9 s](https://github.com/isabella-sciences/phys-bisect/releases/download/v0.2.0/go2-slip.mp4) · [Watch timestep comparison · 11 s](https://github.com/isabella-sciences/phys-bisect/releases/download/v0.2.0/two-milliseconds.mp4) · [Vertical cut](https://github.com/isabella-sciences/phys-bisect/releases/download/v0.2.0/panda-vertical-18s.mp4)

The films show simulated motion. Camera moves and controls are scripted, and the CLI segment replays captured output.

```sh
uvx --from git+https://github.com/isabella-sciences/phys-bisect phys-bisect demo pin-insertion --sweep --open
```

In a checkout, run `uvx --from . phys-bisect examples/jam.mcap --sweep --open`. [Try the browser replay](https://isabella-sciences.github.io/phys-bisect/) or download [index.html](https://github.com/isabella-sciences/phys-bisect/releases/latest/download/index.html) and open it from disk. All ten cases run offline. The package is installed from GitHub using the command above.

## Find the first bad sample

In this **simulated Franka Panda** run, the arm swings into position and lowers a pin. Joint 1 gets its commands late. The joints controlling descent keep their original schedule.

| Time | What the recording shows |
| ---: | --- |
| 300 ms | All 64 trials start from the same saved state. |
| 348 ms | Joint 1 leaves tolerance. Two more samples confirm the mismatch at 352 ms. |
| 1,220 ms | The pin loads the rim, 872 ms after the first mismatch. |
| 1,340 ms | The scoring window ends. The remaining 660 ms test the predictions. |

Only the **240 ms command delay** passes both gates. Its predicted tip load differs from the recorded signal by **0.180 N RMS** on the reserved tail. The injected fault is in the candidate list and the simulated data share the solver’s model. Try **Cases → Blocked slot** to see what happens when twelve offsets fit the same trace, including offsets in opposite directions.

**Try it blind.** Select **Blind test** before filtering. Drag to orbit, scrub the trace, then use **F** to filter and **S** to restore the swarm. Keys **1–5** switch between RGB, wireframe, contact forces, points and depth. **Space** plays, **R** resets. **Scores** opens every candidate.

## Would two milliseconds change the outcome?

![Two MuJoCo trials with the same 2 ms integration step. Peak forces both round to 834 N. The 98 ms delay reaches 31.99 mm and the 100 ms delay reaches 29.49 mm.](docs/media/threshold.jpg)

Both impacts round to **834 N**. Only the left pin reaches the chosen **30 mm** depth. Now keep both command streams identical and halve the simulator timestep.

| Integration step | 98 ms delay | 100 ms delay | Trials reaching 30 mm in this pair |
| --- | ---: | ---: | ---: |
| [2 ms](docs/panda-sweep.csv) | 31.99 mm | 29.49 mm | 1 |
| [1 ms](docs/panda-1ms-sweep.csv) | 28.57 mm | 24.57 mm | 0 |
| [0.5 ms](docs/timestep.csv) | 25.15 mm | 19.80 mm | 0 |
| [0.25 ms](docs/timestep.csv) | 23.91 mm | 18.04 mm | 0 |

The verdict changed with the integration step. This boundary is a property of a particular simulation. Deriving a hardware timing limit would require independent measurements and a validated contact model.

Press **D** for **Sweep**, choose **98 ms**, then press **T** to switch integration steps. Use the arrow keys to test neighboring delays. The two 121-run sweeps measure task outcomes independently of the 64 fits. Commands update at 500 Hz throughout. [Inspect the experiment](docs/method.md#numerical-sensitivity).

## When a foot starts to slide

![Simulated Unitree Go2 on a 20 degree ramp, with trajectories under different ground friction settings.](docs/media/go2.png)

A simulated **Unitree Go2** holds a stance on a 20° ramp. The right front foot load diverges at **300 ms**. The base moves 10 cm farther downhill than the nominal run by **608 ms**. Of 64 friction coefficients, only **μ = 0.14** fits the recorded channels. [Inspect the slope sweep](docs/go2-sweep.csv).

```sh
uv run phys-bisect examples/slip.mcap --sweep --open
uv run phys-bisect demo shifted-socket --open
uv run phys-bisect demo double-fault --open
uv run phys-bisect demo list
```

## What do real recordings show?

In all 50 episodes of a [LeRobot pick-and-place dataset](https://huggingface.co/datasets/lerobot/svla_so101_pickplace), state at frame i most closely matched action at i − 4 among shifts from zero to eight. Median error fell from 5.50 to 1.57 logged units. Controller response and logging alignment can both contribute. The data alone cannot separate them.

![Median RMS is lowest at four frames. Thin lines show each of 50 episodes.](docs/media/lag.svg)

[Read the experiment and cross-check](docs/study.md) · [Episode results](docs/episodes.csv) · [80 simulation regressions](docs/benchmark.csv)

## Use your own data

| Input | Comparison |
| --- | --- |
| MCAP, CSV, JSON or LeRobot Parquet | Synchronized commands and observations in the same units. Test shifts and first-order responses. |
| A trusted MJCF plus aligned telemetry | Replay from reset. Test individual actuator delays against joint and sensor observations. |
| Two synchronized videos | Compare single colored fiducial tracks in pixels. |
| Included fixtures | Replay the Panda, Go2 and six Cartesian experiments, or inspect five recorded LeRobot excerpts. |

Each run writes a standalone `index.html` and a `report.json`. MCAP input with a mismatch also produces a separate `marker.mcap` for Foxglove. The original stays untouched. The HTML contains telemetry. Only share it with people who can see the source data.

Python 3.11+ runs the solver on CPU. Install from a checkout with `uv tool install .`. The robot viewer uses WebGPU or WebGL 2 and can fall back to signal plots. Custom models and generic recordings use plots. Optional extras include `lerobot`, `ros2`, `video`, `agent` and `dev`.

[Input contracts](docs/inputs.md) · [Five MCP tools and skill](docs/agents.md) · [Reproduce the experiments and films](docs/development.md) · [A fault the log misses](docs/method.md#the-masked-fault)

Original code under [MIT](LICENSE). Adapted [MuJoCo Menagerie models](phys_bisect/models/NOTICE) retain [Apache 2.0](phys_bisect/models/panda/LICENSE) and [BSD 3-Clause](phys_bisect/models/go2/LICENSE). The five [LeRobot excerpts](phys_bisect/data/NOTICE) retain [Apache 2.0](phys_bisect/data/LICENSE-2.0.txt).

## Contribute and cite

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and issue guidance. The [citation file](CITATION.cff) identifies this software and release. Please include the commit or release version when reporting an experiment.

Built by Isabella Sciences.
