"""Standalone, network-free reports. Render code and data are in the wheel."""

import json
from pathlib import Path

import numpy as np

from .io import marker

WEB = Path(__file__).with_name("web")


def payload(report, arrays):
    n = report["samples"]
    # Preserve the exact onset, tail split, and bisection probes when thinning display data.
    mandatory = [
        k for k in (report["index"], report["split"], report["checkpoint"]) if k is not None
    ]
    ids = np.unique(
        np.r_[
            np.linspace(0, n - 1, min(1500, n), dtype=int),
            np.array(mandatory + [p[0] for p in report["probes"]], dtype=int),
        ]
    )
    data = {
        k: v[ids].round(9).tolist()
        for k, v in arrays.items()
        if k not in ("action", "best", "predictions", "preview_indices", "mechanism")
    }
    data["ids"] = ids.tolist()
    # Limit branch preview resolution for wide real logs. Metrics always use every sample.
    sub = arrays.get("preview_indices", ids)
    data["branchTime"] = arrays["time"][sub].round(9).tolist()
    data["paths"] = [p.round(8).tolist() for p in arrays["predictions"]]
    if "mechanism" in arrays:
        data["mechanism"] = arrays["mechanism"]
    return {"run": report, **data}


def html(data):
    def asset(name):
        return (WEB / name).read_text(encoding="utf-8")

    robots = any("mechanism" in case for case in data.get("cases", [data]))
    player = asset("rig.js") + "\n" + asset("viewer.js")
    if robots:
        player = (
            asset("robot.js")
            + "\n"
            + asset("stage.js")
            + "\nif (!initRobots()) {\n"
            + player
            + "\n}"
        )
    blob = json.dumps(data, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")
    return (
        asset("index.html")
        .replace("/*STYLE*/", asset("style.css"))
        .replace("/*SCRIPT*/", player)
        .replace("/*DATA*/", blob)
    )


def save(trace, report, arrays, directory):
    directory = Path(directory)
    directory.mkdir(exist_ok=True, parents=True)
    if any((directory / p).exists() for p in ("report.json", "index.html", "marker.mcap")):
        raise FileExistsError(f"Choose a fresh output directory. {directory} contains a report.")
    data = payload(report, arrays)
    (directory / "index.html").write_text(html(data), encoding="utf-8")
    (directory / "report.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )
    marker(trace, report, directory / "marker.mcap")
    return directory / "index.html"
