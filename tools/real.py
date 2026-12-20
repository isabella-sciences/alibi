"""Regenerate five offline excerpts and an aggregate study from pinned LeRobot data."""

import argparse
import csv
from collections import Counter
from pathlib import Path

import numpy as np

from alibi_robotics.engine import tracking
from alibi_robotics.io import load

REV = "f641879e22172be7e8161d5e6c1503c2d2feb657"
REPO = "lerobot/svla_so101_pickplace"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--parquet", type=Path)
    args = parser.parse_args()
    if args.parquet is None:
        from huggingface_hub import hf_hub_download

        args.parquet = hf_hub_download(
            REPO, "data/chunk-000/file-000.parquet", repo_type="dataset", revision=REV
        )
    records = []
    direct = []
    bundle = {}
    for j in range(50):
        t = load(args.parquet, episode=j)
        if j < 5:
            bundle[f"ep{j}"] = np.column_stack((t.t, t.action, t.observed)).astype(np.float32)
        r, _ = tracking(t, [2] * 6)
        # Fixed support for all lags, no interpolation, simulator or threshold.
        rmse = np.array(
            [
                np.sqrt(np.mean((t.action[8 - d : len(t.t) - d] - t.observed[8:]) ** 2, axis=0))
                for d in range(9)
            ]
        )
        direct.append(rmse)
        best = r["branches"][0] if r["branches"] else {}
        records.append(
            dict(
                episode=j,
                samples=len(t.t),
                onset_s=r["time_s"],
                channel=r["channel"],
                best_frame_shift=int(np.argmin(np.mean(rmse**2, axis=1))),
                compatible=r["survivors"],
                family=best.get("family"),
                parameter=best.get("label"),
                fit=best.get("fit"),
                tail=best.get("test"),
            )
        )
    np.savez_compressed("alibi_robotics/data/pickplace.npz", **bundle)
    with open("docs/episodes.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=records[0].keys())
        w.writeheader()
        w.writerows(records)
    direct = np.stack(direct)
    from lag_figure import render

    render(direct)
    print("median pooled RMS by shift", np.median(np.sqrt(np.mean(direct**2, axis=2)), axis=0))
    print("per-axis best lags", Counter(np.argmin(direct, axis=1).ravel()))
    print(Counter((r["family"], r["parameter"]) for r in records))
    print("total rows", sum(r["samples"] for r in records))
    print(
        "compatible min/median/max", np.percentile([r["compatible"] for r in records], [0, 50, 100])
    )


if __name__ == "__main__":
    main()
