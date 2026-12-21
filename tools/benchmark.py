"""Deterministic regression study. Every subject is simulated using the same model family."""

import argparse
import csv
import sys

from alibi_robotics.physics import CASES, Change, analyze, example


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=5)
    args = p.parse_args()
    output = csv.writer(sys.stdout, lineterminator="\n")
    output.writerow(
        [
            "scenario",
            "seed",
            "status",
            "onset_s",
            "passes",
            "fit_family",
            "parameter",
            "fit",
            "holdout",
        ]
    )
    for name, change in {
        **CASES,
        "pin-insertion": None,
        "go2-slip": None,
        "off-grid": Change(delay_ms=230),
        "masked": Change(delay_ms=200, offset_mm=5),
    }.items():
        for seed in range(args.seeds):
            report, _ = analyze(example(name, seed, change=change))
            best = (report["branches"] or [{}])[0]
            output.writerow(
                [
                    name,
                    seed,
                    report["status"],
                    report["time_s"],
                    report["survivors"],
                    *(best.get(k) for k in ["family", "label", "fit", "test"]),
                ]
            )


if __name__ == "__main__":
    main()
