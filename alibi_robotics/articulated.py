"""Controlled fault injections on the Menagerie Panda and Go2 models."""

import copy
import os
from functools import lru_cache
from pathlib import Path

import mujoco as mj
import numpy as np

from .engine import Trace, compare
from .physics import DT, initial, simulate

MODELS = Path(__file__).with_name("models")
ROBOTS = {"pin-insertion": "panda", "go2-slip": "go2"}
FORK = 150


@lru_cache(maxsize=2)
def model(key):
    if key not in ("panda", "go2"):
        raise ValueError("Unknown model")
    return mj.MjModel.from_xml_path(str(MODELS / key / "model.xml"))


def start_state(key):
    m = model(key)
    s = initial(m)
    if key == "panda":
        s[1:10] = [-1.56, -0.1, 0, -1.74, 0, 1.64, np.pi / 4, 0.014, 0.014]
    else:
        a = np.deg2rad(20.0)
        s[1:8] = [0.3 * np.sin(a), 0, 0.3 * np.cos(a), np.cos(a / 2), 0, np.sin(a / 2), 0]
        s[8:20] = m.key_qpos[0, 7:]
    return s


def controls(key):
    t = np.arange(1001) * DT

    def ramp(a, b):
        x = np.clip((t - a) / (b - a), 0, 1)
        return x * x * (3 - 2 * x)

    if key == "panda":
        u = np.tile(np.r_[start_state(key)[1:8], 0.014 * 255 / 0.04], (len(t), 1))
        u[:, 0] += 1.56 * ramp(0.32, 0.91)
        z = 0.66 * (ramp(0.86, 1.18) - ramp(1.55, 1.91))
        u[:, 3] -= z
        u[:, 5] += z
        return u
    return np.tile(start_state(key)[8:20], (len(t), 1))


def grid(key):
    if key == "go2":
        for i in range(1, 65):
            yield "Ground friction", f"μ {i * 0.01:.2f}", i * 0.01
    else:
        for j in range(1, 17):
            yield "J1 delay", f"{40 * j} ms", j * 40
            yield "J1 time constant", f"{45 * j} ms", j * 45
            yield "J1 travel", f"{j * 6}%", 0.06 * j
            yield "J1 rate limit", f"{j * 0.215:.3f} rad/s", 0.215 * j


def alter(key, actions, setting):
    m = model(key)
    if setting is None:
        return m, actions
    family, _, v = setting
    if key == "go2":
        m = copy.copy(m)
        m.geom("slope").friction[0] = v
        return m, actions
    u = actions.copy()
    if family == "J1 delay":
        u[:, 0] = actions[np.maximum(np.arange(len(u)) - int(v / 2), 0), 0]
    elif family == "J1 time constant":
        alpha = -np.expm1(-2 / v)
        for k in range(1, len(u)):
            u[k, 0] = u[k - 1, 0] + alpha * (u[k, 0] - u[k - 1, 0])
    elif family == "J1 travel":
        u[:, 0] = u[0, 0] + v * (u[:, 0] - u[0, 0])
    elif family == "J1 rate limit":
        for k in range(1, len(u)):
            u[k, 0] = u[k - 1, 0] + min(v * DT, max(-v * DT, u[k, 0] - u[k - 1, 0]))
    return m, u


def scales(key):
    if key == "panda":
        return np.r_[[0.00018] * 7, [0.00002] * 2, [0.00008] * 3, 0.18]
    return np.r_[[0.00025] * 3, [0.0001] * 4, [0.0003] * 12, [0.25] * 4]


def reference(key, u):
    return simulate([model(key)], start_state(key), [u], 1)


def example_robot(case, seed=17, setting=None):
    key = ROBOTS[case]
    u = controls(key)
    states, ref = reference(key, u)
    target = setting or (
        ("J1 delay", "240 ms", 240) if key == "panda" else ("Ground friction", "μ 0.14", 0.14)
    )
    variant, commands = alter(key, u, target)
    _, out = simulate([variant], states[0, FORK], [commands[FORK:]], 1)
    y = np.vstack([ref[0, :FORK], out[0]])
    measured = y + np.random.default_rng(seed).normal(size=y.shape) * scales(key)
    return Trace(np.arange(len(u)) * DT, u, measured, "Synthetic / " + case, rig=key)


def analyze_robot(trace, scale=None, workers=None, **options):
    key = trace.rig
    m = model(key)
    if len(trace.t) != 1001 or not np.allclose(np.diff(trace.t), DT, atol=1e-8):
        raise ValueError("The controlled experiments require 1,001 samples at 500 Hz.")
    if trace.action.shape[1] != m.nu or trace.observed.shape[1] != m.nq + m.nsensordata:
        raise ValueError("Incompatible robot telemetry.")
    states, ref = reference(key, trace.action)
    if key == "panda":
        labels = [f"J{i + 1} [rad]" for i in range(7)] + [
            "Left [m]",
            "Right [m]",
            "Tip X [m]",
            "Tip Y [m]",
            "Tip Z [m]",
            "Contact [N]",
        ]
    else:
        labels = (
            ["Base X [m]", "Base Y [m]", "Base Z [m]", "qw", "qx", "qy", "qz"]
            + [m.joint(i).name for i in range(1, 13)]
            + [f"{k} [N]" for k in ("FL", "FR", "RL", "RR")]
        )

    def predict(i):
        if i < FORK:
            return 0, []
        configs = list(grid(key))
        variants = [alter(key, trace.action, row) for row in configs]
        _, out = simulate(
            [p[0] for p in variants],
            states[0, FORK],
            [p[1][FORK:] for p in variants],
            workers if workers is not None else min(os.cpu_count() or 1, 8),
        )
        return FORK, (
            (row[0], row[1], np.vstack((ref[0, :FORK], q)))
            for row, q in zip(configs, out, strict=True)
        )

    # Keep sharp contact transients when subsampling the visual paths.
    impact = np.flatnonzero(np.abs(np.diff(trace.observed[:, -1])) > 5) if key == "panda" else []
    detail = np.unique(
        np.clip(np.add.outer(np.asarray(impact, dtype=int), np.arange(-1, 5)), 0, 1000)
    )
    r, a = compare(
        trace,
        ref[0],
        scales(key) if scale is None else scale,
        labels,
        predict,
        display_samples=detail,
        **options,
    )
    if key == "panda":
        hits = np.flatnonzero(trace.observed[:, -1] > 2)
        r["event_index"] = int(hits[0]) if len(hits) else None
        r["peak_force_n"] = float(trace.observed[:, -1].max())
    else:
        from .sweep import downhill_delta

        shift = downhill_delta(trace.observed, ref[0])
        hits = np.flatnonzero(shift > 0.1)
        r["event_index"] = int(hits[0]) if len(hits) else None
        r["max_slip_m"] = float(shift.max())
    r["event_s"] = r["event_index"] * DT if r["event_index"] is not None else None
    if r["time_s"] is not None and r["event_s"] is not None:
        r["lead_s"] = r["event_s"] - r["time_s"]
    import base64

    from .contact import vectors

    path = MODELS / key
    a["mechanism"] = dict(
        mesh=base64.b64encode((path / "display.bin.gz").read_bytes()).decode(),
        vectors=vectors(trace, r),
        license=(path / "LICENSE").read_text(encoding="utf-8"),
        notice=(MODELS / "NOTICE").read_text(encoding="utf-8"),
        origin="Adapted from google-deepmind/mujoco_menagerie at c78175e250ba36b0c131b8886bdce64eb77bb22a",
    )
    return r, a
