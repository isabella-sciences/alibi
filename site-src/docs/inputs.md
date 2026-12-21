# Bring a recording

From the checkout, use `uv run alibi`. Add `--open` to launch the result, `--out PATH` to choose a fresh directory or `--json` for a machine-readable report on standard output. The default directory is `replays/<timestamp>/`. The CLI does not upload logs.

[Download the example recordings](https://isabella-sciences.github.io/alibi/assets/alibi-examples.zip) and unzip them into a fresh directory. The [format selector](https://isabella-sciences.github.io/alibi/#inputs) gives the command for each file.

- `jam.mcap` contains the simulated Panda run. Open it together with `marker.mcap` in Foxglove to inspect the onset at 348 ms.
- `joint.csv` and `joint.json` contain just the first joint’s target and position from that run. The paired screen compares those signals directly. The MCAP example instead compares all 13 channels with a simulated reference, so the onset and verdict can differ.
- `pickplace.parquet` contains the first recorded SO-101 episode from [LeRobot](https://huggingface.co/datasets/lerobot/svla_so101_pickplace/tree/f641879e22172be7e8161d5e6c1503c2d2feb657). It has no fault label. See `NOTICE.txt` in the archive for provenance.

## First check the signals

Every comparison needs increasing timestamps, 12 or more finite samples and a stable channel order. The paired-signal screen compares a desired trajectory with an observed trajectory in the **same coordinates and units**. A velocity command paired with a joint position will give meaningless results. The screen assumes a known sensor-to-action mapping even when both vectors have the same length.

Set `--scale` to a positive scale in each observed channel's native units. By default the generic screen uses 1% of the combined range per channel with a floor of 0.000001. This descriptive scale includes the full record. Use an independently calibrated scale for an evaluation. The five bundled LeRobot cases use 2 logged units per axis. Defaults are `--threshold 4 --sustain 3 --gate 2`. Reported times are relative to the first sample.

## MCAP and Foxglove

```sh
uv run alibi examples/jam.mcap --sweep --out out/jam
uv run alibi examples/slip.mcap --sweep --open
uv run alibi demo weak-drive --save-mcap out/drive.mcap
uv run alibi out/drive.mcap --open
```

Use one synchronized topic. The default is `/phys/trace` with JSON arrays named `action` and `observed`. For another topic, pass dotted keys or a numeric index. These examples assume a servo topic with position targets and measurements.

```sh
uv run alibi servo.mcap --topic /servo --action target --observed feedback.position
uv run --extra ros2 alibi servo.mcap --topic /servo --action target.0 --observed position.0 --scale 0.01
```

The optional ROS 2 decoder needs a CDR channel with an embedded ros2msg schema. Separate topics must be synchronized upstream. The [MCAP reader](https://mcap.dev/docs/python/mcap-apidoc/mcap.reader) uses log time in nanoseconds. Receipt time may differ from sensor time.

An MCAP run with a mismatch produces `marker.mcap`. Load it alongside the original recording and inspect `/alibi/event` in the Foxglove Log panel. It contains one [foxglove.Log](https://docs.foxglove.dev/docs/sdk/schemas/log) entry at the source log time. No cloud event is created. The MCAP channel metadata key `rig` selects a reference fixture. JSON accepts the same key at the top level. Only use a fixture tag when the reset pose, units, commands, checkpoint and sensor order match exactly. The robot fixtures require 1,001 samples at 500 Hz. For other rigs use a local MJCF or paired channels.

| Fixture | Input | Controls | Observations |
| --- | --- | --- | --- |
| `panda` | `examples/jam.mcap` | Seven joint targets and gripper command | Seven angles, two finger positions, tip XYZ and normal load |
| `go2` | `examples/slip.mcap` | Twelve stance targets | Base XYZ, quaternion wxyz, twelve joint angles and FL, FR, RL, RR loads |
| `pin-v1` | `examples/cartesian.mcap` | X and Z targets | X, Z and Z drive force |

Use `--sweep` with Panda or Go2 to add simulated task outcomes. The ordinary diagnostics still use 64 fixed hypotheses. The [method](https://github.com/isabella-sciences/alibi/blob/main/docs/method.md) defines thresholds and conventions.

## LeRobot v3

```sh
uv run --extra lerobot alibi hf://lerobot/svla_so101_pickplace --episode 0 --revision f641879e22172be7e8161d5e6c1503c2d2feb657 --scale 2,2,2,2,2,2 --open
uv run --extra lerobot alibi ./dataset --episode 3
uv run --extra lerobot alibi file-000.parquet --episode 3
```

The Hub route resolves a revision, looks up the episode in [v3 metadata](https://huggingface.co/docs/lerobot/en/porting_datasets_v3), downloads its standard data shard and filters the rows by episode. It expects the standard `data/chunk-000/file-000.parquet` layout. Local directories search all data shards. Default columns are `timestamp`, `action` and `observation.state`. Check the dataset card for action semantics. No videos, policies or remote Python code are loaded.

## CSV and JSON

```sh
uv run alibi servo.csv --action target_x,target_z --observed x,z --scale 0.0001,0.0001
uv run alibi servo.json --scale 0.0001,0.0001
```

Use a CSV header such as `time_s,target_x,target_z,x,z` and one row per sample. JSON uses an object with keys `time_s`, `action` and `observed`, each containing an array with one entry per time. Each action and observation may be a scalar or a flat numerical vector. Sort chronologically before export.

## A calibrated MuJoCo model

```sh
uv run alibi examples/cartesian.mcap --model alibi_robotics/pin.xml --scale 0.000045,0.000045,0.12
```

This deliberately runs the custom-model path. It tests per-actuator delays and shows signal plots. Supply a **trusted** local MJCF with a reset pose consistent with the first sample. Use `model.nu` controls in actuator order, then record all `qpos` followed by all `sensordata` in the observation vector. The sample period must match the model timestep. Use the start-of-step convention. Normalize quaternion signs and unwrap angles upstream if needed. No automatic geometry fitting, coordinate transforms, unit inference, contact reconstruction or hidden controller state estimation is performed.

## Paired video

```sh
uv run --extra video alibi video actual.mp4 --reference expected.mp4 --color ff6600 --radius 45 --scale 2,2 --open
```

Use two aligned constant-rate clips with identical framing, length, frame rate and dimensions. Each must contain a single visible fiducial matching the chosen RGB color within the per-channel radius. The tracker uses the centroid of one connected region of at least nine pixels. It rejects missing or ambiguous markers. Check for compression artifacts and occlusion. This compares 2D paths in pixels. It cannot measure force, diagnose friction or certify physical plausibility from arbitrary footage.

## Interpreting output

`report.json` contains exact indices, elapsed times, normalization scales, prefix probes, fit and tail scores, and per-channel tail RMSE. `index.html` includes observed and predicted data, the source label and interactive controls. Downsampling is display only. Trajectories, file names and derived metrics may be sensitive. Inspect exports before sharing. The standalone viewer has no analytics or remote scripts.

## Checking a mapping before you trust a result

Two runs settle whether a mapping is right, and both are cheaper than debugging a wrong verdict.

1. **A segment where nothing fails.** Run the trace on the clean part of the recording, or on a control run of the same motion. A correct mapping and a defensible scale give *within tolerance*. If the clean segment mismatches, the mapping or the scale is wrong and no result from the faulty segment can be trusted.
2. **A segment where you already know the answer.** Run it on the part you have diagnosed by hand. If the onset lands where you expect and the surviving candidates include the change you know about, the mapping is usable.

The mistakes that produce plausible but wrong results, in order of frequency:

- **Topic or field mismatch.** `--topic /servo --action target` reads the commanded target; `--observed position` reads the measured position. Swapping them inverts the residual and produces a mismatch at the first sample of motion.
- **Degrees against radians.** A scale expressed in radians applied to a log in degrees divides the residual by roughly 57 too little, and every candidate family fails.
- **Commanded against measured.** A trace built from two measured channels tests tracking, not tracking against command. It can still find an onset, but the delay families then describe a controller, not a plant.
- **Gripper units.** LeRobot recordings log the gripper in normalized units in some datasets and in millimetres in others. Mixing them makes the gripper channel the largest contributor at the onset.
- **Timestamps.** MCAP log time is what Alibi reads. A bag recorded with receipt-time stamping carries the transport delay inside the signal, which is exactly the failure that looks like a real delay fault.
