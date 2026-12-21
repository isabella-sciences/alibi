"""Batched MuJoCo rollouts. The pin rig is one concrete instance of the model protocol."""

import os
from dataclasses import dataclass, replace
from itertools import islice
from pathlib import Path

import mujoco as mj
import numpy as np
from mujoco import rollout

from .engine import Trace, compare

PIN = Path(__file__).with_name("pin.xml")
N = 1001
DT = 0.002
NOISE = np.array([0.000045, 0.000045, 0.12])


@dataclass(frozen=True)
class Change:
    delay_ms: int = 0
    offset_mm: float = 0
    mass: float = 1
    gain: float = 1


CASES = {
    "cartesian-pin": Change(delay_ms=240),
    "shifted-socket": Change(offset_mm=-5),
    "heavy-carriage": Change(mass=2.5),
    "weak-drive": Change(gain=0.4),
    "double-fault": Change(delay_ms=200, mass=2),
    "clean": Change(),
}


def commands():
    t = np.arange(N) * DT

    def move(start, end):
        u = np.clip((t - start) / (end - start), 0, 1)
        return u * u * (3 - 2 * u)

    return np.column_stack(
        (0.044 * move(0.34, 0.88), -0.077 * (move(0.81, 1.04) - move(1.45, 1.78)))
    )


def grid():
    for j in range(1, 17):
        yield "X delay", f"{j * 20} ms", Change(delay_ms=j * 20)
    for j in [*range(-8, 0), *range(1, 9)]:
        yield "Socket shift", f"{j:+d} mm", Change(offset_mm=j)
    for j in range(1, 17):
        yield "Moving mass", f"{1 + j / 8:g}x", Change(mass=1 + j / 8)
    for j in range(1, 17):
        yield "X stiffness", f"{1 - j * 0.05:g}x", Change(gain=1 - j * 0.05)


def setup(model, change, action):
    # Copy before varying physical constants. Inertia scales with mass at fixed shape.
    import copy

    m = copy.copy(model)
    u = action.copy()
    if change.delay_ms:
        ticks = int(round(change.delay_ms / (1000 * m.opt.timestep)))
        u[:, 0] = action[np.maximum(np.arange(len(u)) - ticks, 0), 0]
    if change.offset_mm:
        m.body("socket").pos[0] += change.offset_mm * 0.001
    if change.mass != 1:
        m.body("carriage").mass[:] *= change.mass
        m.body("carriage").inertia[:] *= change.mass
    if change.gain != 1:
        m.actuator_gainprm[0, 0] *= change.gain
        m.actuator_biasprm[0, 1] *= change.gain
    mj.mj_setConst(m, mj.MjData(m))
    return m, u


def initial(m):
    x = np.empty(mj.mj_stateSize(m, mj.mjtState.mjSTATE_FULLPHYSICS))
    mj.mj_getState(m, mj.MjData(m), x, mj.mjtState.mjSTATE_FULLPHYSICS)
    return x


def simulate(models, start, actions, workers):
    if not 1 <= workers <= 64:
        raise ValueError("workers must be between 1 and 64")
    data = [mj.MjData(models[0]) for _ in range(min(len(models), workers))]
    states, sensors = rollout.rollout(models, data, start[None, :], control=np.stack(actions))
    if np.any(np.diff(states[:, :, 0], axis=1) <= 0) or not np.all(np.isfinite(states)):
        raise ValueError("A MuJoCo rollout diverged. Check timestep and control units.")
    # Sensor values describe the start of each step, qpos in states its end.
    before = np.concatenate([np.tile(start, (len(models), 1, 1)), states[:, :-1]], axis=1)
    y = np.concatenate([before[:, :, 1 : 1 + models[0].nq], sensors], axis=2)
    return before, y


def example(case="pin-insertion", seed=17, *, change=None):
    if case in ("pin-insertion", "go2-slip") and change is None:
        from .articulated import example_robot

        return example_robot(case, seed)
    m = mj.MjModel.from_xml_path(str(PIN))
    u = commands()
    model, ctrl = setup(m, change or CASES[case], u)
    _, y = simulate([model], initial(model), [ctrl], 1)
    obs = y[0] + np.random.default_rng(seed).normal(size=y[0].shape) * NOISE
    return Trace(np.arange(len(u)) * DT, u, obs, "Synthetic / " + case, rig="pin-v1")


def analyze(trace, scale=None, model_path=None, workers=None, **options):
    """Use a local trusted MJCF with qpos + sensordata observations, or the built-in pin."""
    if model_path is None and trace.rig in ("panda", "go2"):
        from .articulated import analyze_robot

        return analyze_robot(trace, scale=scale, workers=workers, **options)
    if model_path is None and trace.rig != "pin-v1":
        from .engine import tracking

        return tracking(trace, scale, **options)
    pin = model_path is None
    if not pin:
        trace = replace(trace, rig="custom")
    model = mj.MjModel.from_xml_path(str(model_path or PIN))
    dt = model.opt.timestep
    if not np.allclose(np.diff(trace.t), dt, rtol=1e-4, atol=1e-7):
        raise ValueError("Resample the log onto the model timestep before simulation.")
    if trace.action.shape[1] != model.nu or model.nu < 1:
        raise ValueError(f"Expected {model.nu} control channels, with at least one actuator.")
    if trace.observed.shape[1] != model.nq + model.nsensordata:
        raise ValueError("Expected all qpos followed by all sensordata.")
    if scale is None and not pin:
        raise ValueError("Supply --scale for every qpos and sensor channel in model units.")
    state, y = simulate([model], initial(model), [trace.action], 1)
    labels = (
        ["X [m]", "Z [m]", "Axial drive [N]"]
        if pin
        else [f"qpos {j}" for j in range(model.nq)]
        + [f"sensor {j}" for j in range(model.nsensordata)]
    )

    def predict(i):
        # A shared rest checkpoint precedes excitation. Never transfer post-fault
        # nominal velocities into a branch with different mass or actuator dynamics.
        start = min(i, int(0.30 / dt)) if pin and np.all(trace.action[: int(0.30 / dt)] == 0) else 0

        def variants():
            if pin:
                for name, label, change in grid():
                    yield name, label, *setup(model, change, trace.action)
                return
            step = min(max(1, round(0.020 / dt)), max(1, (len(trace.t) - 1) // 16))
            for idx in range(model.nu):
                for j in range(1, 17):
                    offset = step * j
                    if offset >= len(trace.t):
                        break
                    u = trace.action.copy()
                    u[:, idx] = trace.action[np.maximum(np.arange(len(u)) - offset, 0), idx]
                    yield f"Actuator {idx}", f"{offset * dt * 1000:g} ms", model, u

        # Bound working memory for longer recordings.
        def batches():
            size = max(1, min(64, 2_000_000 // (len(trace.t) * state.shape[2])))
            stream = islice(variants(), 64)
            while group := list(islice(stream, size)):
                _, out = simulate(
                    [row[2] for row in group],
                    state[0, start],
                    [row[3][start:] for row in group],
                    workers if workers is not None else min(os.cpu_count() or 1, 8),
                )
                for row, pred in zip(group, out, strict=True):
                    yield row[0], row[1], np.vstack((y[0, :start], pred))

        return start, batches()

    return compare(trace, y[0], NOISE if scale is None else scale, labels, predict, **options)
