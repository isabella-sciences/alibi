"""Check the Panda result against the integration step with the same 500 Hz commands."""

import copy
import csv
from pathlib import Path

import numpy as np

from alibi_robotics.articulated import DT, alter, controls, model, start_state
from alibi_robotics.physics import simulate


def audit():
    commands = controls("panda")
    for substeps in (1, 2, 4, 8):
        m = copy.copy(model("panda"))
        m.opt.timestep = DT / substeps
        for ms in (0, 76, 78, 98, 100, 240):
            _, delayed = alter("panda", commands, ("J1 delay", "", ms))
            # Zero-order hold keeps control updates aligned, including the last sample.
            u = np.repeat(delayed, substeps, axis=0)[: 1000 * substeps + 1]
            _, y = simulate([m], start_state("panda"), [u], 1)
            p = y[0]
            depth = 1000 * (0.198 - p[:, 11])
            load = p[:, 12]
            yield dict(
                step_ms=m.opt.timestep * 1000,
                delay_ms=ms,
                peak_n=float(load.max()),
                max_depth_mm=float(depth.max()),
                contact=bool(load.max() > 2),
                reach=bool(depth.max() >= 30),
            )


if __name__ == "__main__":
    rows = list(audit())
    with Path("docs/timestep.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
