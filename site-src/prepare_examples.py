"""Refresh the landing page samples with uv run --extra lerobot python site-src/prepare_examples.py."""

import csv
import io
import json
import tempfile
import zipfile
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

from alibi_robotics.articulated import analyze_robot
from alibi_robotics.io import load, marker, recorded

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "docs/alibi-site/assets"


def delay_chart():
    """Use the existing replay paths for display and its full-rate scores for decisions."""
    html = (ROOT / "docs/index.html").read_text(encoding="utf-8")
    data = html.split('<script type="application/json" id="data">')[1].split("</script>")[0]
    case = next(c for c in json.loads(data)["cases"] if c["run"]["rig"] == "panda")
    run = case["run"]
    delays = []
    for row, path in zip(run["branches"], case["paths"], strict=True):
        if row["family"] == "J1 delay":
            delays.append(
                {
                    "ms": int(row["label"].split()[0]),
                    "fit": row["fit"],
                    "tail": row["test"],
                    "passed": row["passed"],
                    "angle": [round(q[0], 5) for q in path],
                }
            )
    delays.sort(key=lambda item: item["ms"])
    if [item["ms"] for item in delays] != list(range(40, 641, 40)):
        raise ValueError("Refresh the pose sheet and slider for the new delay grid.")
    chart = {
        "onset": run["time_s"],
        "split": run["split_s"],
        "time": case["branchTime"],
        "observed": [round(q[0], 5) for q in case["observed"]],
        "delays": delays,
    }
    (ASSETS / "delay.json").write_text(json.dumps(chart, separators=(",", ":")) + "\n")


def sample_pack():
    source = ROOT / "examples/jam.mcap"
    trace = load(source)
    report, _ = analyze_robot(trace)
    columns = {
        "time_s": trace.t.tolist(),
        "target": trace.action[:, 0].tolist(),
        "position": trace.observed[:, 0].tolist(),
    }
    text = io.StringIO()
    writer = csv.writer(text)
    writer.writerow(columns)
    writer.writerows(zip(*columns.values(), strict=True))

    episode = recorded("pickplace-0")
    table = pa.table(
        {
            "episode_index": [0] * len(episode.t),
            "timestamp": episode.t,
            "action": episode.action.tolist(),
            "observation.state": episode.observed.tolist(),
        }
    )
    parquet = io.BytesIO()
    pq.write_table(table, parquet)
    data_dir = ROOT / "alibi_robotics/data"
    with tempfile.TemporaryDirectory() as d:
        event = Path(d) / "marker.mcap"
        marker(trace, report, event)
        contents = {
            "jam.mcap": source.read_bytes(),
            "marker.mcap": event.read_bytes(),
            "joint.csv": text.getvalue(),
            "joint.json": json.dumps(columns),
            "pickplace.parquet": parquet.getvalue(),
            "LICENSE-2.0.txt": (data_dir / "LICENSE-2.0.txt").read_bytes(),
            "LICENSE": (ROOT / "LICENSE").read_bytes(),
            "NOTICE.txt": (
                "jam.mcap is the simulated Panda insertion. Open it alongside marker.mcap "
                "in Foxglove. joint.csv and joint.json contain J1 targets and positions "
                "in radians from that simulation.\n\n"
                "pickplace.parquet contains episode 0 from the following data, exported "
                "as a four-column Parquet file with episode_index added.\n"
                + (data_dir / "NOTICE").read_text(encoding="utf-8")
            ),
        }
        with zipfile.ZipFile(ASSETS / "alibi-examples.zip", "w") as pack:
            for name, content in contents.items():
                pack.writestr(zipfile.ZipInfo(name), content, compress_type=zipfile.ZIP_DEFLATED)


if __name__ == "__main__":
    delay_chart()
    sample_pack()
