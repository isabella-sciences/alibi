"""Independent intervention sweeps for the two fixed rigs. No measured data used for scoring."""

import base64
import copy
import gzip

import numpy as np

from .articulated import FORK, alter, grid, model, reference, start_state
from .physics import simulate


def downhill_delta(path, nominal):
    angle = np.deg2rad(20)
    return (path[..., 0] - nominal[..., 0]) * np.cos(angle) - (
        path[..., 2] - nominal[..., 2]
    ) * np.sin(angle)


def interventions(trace, workers=4, *, substeps=1):
    """Evaluate criteria at every physics step. Decimate poses only for display."""
    key = trace.rig
    if key not in ("go2", "panda"):
        raise ValueError("--sweep requires a Panda or Go2 recording.")
    arm = key == "panda"
    if substeps != 1 and (not arm or substeps != 2):
        raise ValueError("Only the Panda sweep supports two physics steps per control sample.")
    fine_model = None

    def hold(u):
        return np.repeat(u, substeps, axis=0)[: 1000 * substeps + 1] if substeps > 1 else u

    if substeps > 1:
        fine_model = copy.copy(model(key))
        fine_model.opt.timestep /= substeps
        state, nominal = simulate([fine_model], start_state(key), [hold(trace.action)], 1)
    else:
        state, nominal = reference(key, trace.action)
    cut = FORK * substeps
    plan = [("J1 delay", f"{ms} ms", ms) for ms in range(0, 242, 2)] if arm else list(grid(key))
    outputs = []
    previews = []
    transitions = []
    # A shared sample grid makes all poses scrub together. Preserve exact extrema as well.
    ids = np.arange(FORK, 1001, 5)
    for j in range(0, len(plan), 16):
        batch = plan[j : j + 16]
        variants = [alter(key, trace.action, setting) for setting in batch]
        _, y = simulate(
            [fine_model if substeps > 1 else m for m, _ in variants],
            state[0, cut],
            [hold(u)[cut:] for _, u in variants],
            workers,
        )
        for setting, path in zip(batch, y, strict=True):
            if arm:
                # The distance refers to the centre of the tip, not a motor setpoint.
                depth_mm = (0.198 - path[:, 11]) * 1000
                peak = float(np.max(path[:, 12]))
                depth = float(depth_mm.max())
                idx = int(depth_mm.argmax())
                if peak <= 2:
                    outcome = "CLEAR" if depth >= 30 else "SHORT"
                else:
                    outcome = "TOUCH + REACH" if depth >= 30 else "SHORT"
                row = dict(
                    parameter=setting[2],
                    depth_mm=depth,
                    peak_n=peak,
                    contact=peak > 2,
                    reach=depth >= 30,
                )
            else:
                slip = downhill_delta(path, nominal[0, FORK:])
                idx = int(slip.argmax())
                outcome = "SLIP" if slip[idx] > 0.1 else "WITHIN 10 CM"
                row = dict(parameter=round(setting[2], 2), displacement_m=float(slip[idx]))
            row.update(outcome=outcome, index=idx / substeps + FORK if substeps > 1 else idx + FORK)
            if outputs and outputs[-1]["outcome"] != outcome:
                transitions.append([outputs[-1]["parameter"], row["parameter"]])
            outputs.append(row)
            # Append the exact extremum to each display trace as a final record.
            preview = path[np.r_[(ids - FORK) * substeps, idx], : model(key).nq + (3 if arm else 0)]
            previews.append(preview)
    # Compact little-endian display buffer. Scores and decisions retain double precision.
    poses = np.asarray(previews, dtype="<f4")
    summary = dict(
        parameter="J1 delay [ms]" if arm else "Ground friction",
        step_ms=2 / substeps,
        samples=len(outputs),
        transitions=transitions,
        rows=outputs,
    )
    data = dict(
        shape=list(poses.shape),
        stride=5,
        start=FORK,
        poses=base64.b64encode(gzip.compress(poses.tobytes(), 6, mtime=0)).decode(),
    )
    return summary, data


def add_sweep(trace, report, arrays, workers=None):
    if report["rig"] != trace.rig:
        raise ValueError("--sweep cannot be combined with a custom model.")
    count = workers if workers is not None else 4
    summary, data = interventions(trace, count)
    if trace.rig == "panda":
        report["fine_sweep"], arrays["mechanism"]["fine_sweep"] = interventions(
            trace, count, substeps=2
        )
    report["sweep"] = summary
    arrays["mechanism"]["sweep"] = data
