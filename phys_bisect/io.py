"""Explicit paired-signal adapters. No MCAP payload is ever executed."""

import csv
import json
import re
from pathlib import Path

import numpy as np
from mcap.reader import make_reader
from mcap.writer import Writer

from .engine import Trace

TOPIC = "/phys/trace"
RECORDED = tuple(f"pickplace-{i}" for i in range(5))


def recorded(case):
    if case not in RECORDED:
        raise ValueError("Choose one of the five offline episodes.")
    episode = int(case[-1])
    with np.load(Path(__file__).parent / "data" / "pickplace.npz", allow_pickle=False) as data:
        a = data[f"ep{episode}"].astype(float)
    return Trace(a[:, 0], a[:, 1:7], a[:, 7:], f"LeRobot / pickplace {episode}", rig="pickplace")


def write_mcap(trace, path):
    schema = {
        "type": "object",
        "properties": {
            "action": {"type": "array", "items": {"type": "number"}},
            "observed": {"type": "array", "items": {"type": "number"}},
        },
    }
    with open(path, "xb") as f:
        w = Writer(f)
        w.start()
        sid = w.register_schema("phys.Trace", "jsonschema", json.dumps(schema).encode())
        channel = w.register_channel(
            TOPIC, "json", sid, metadata={"rig": trace.rig, "source": trace.source}
        )
        for k, t in enumerate(trace.t):
            stamp = (trace.epoch_ns or 0) + round(float(t) * 1e9)
            msg = {"action": trace.action[k].tolist(), "observed": trace.observed[k].tolist()}
            w.add_message(channel, stamp, json.dumps(msg).encode(), stamp, sequence=k)
        w.finish()


def marker(trace, report, path):
    """A separate foxglove.Log MCAP can be opened alongside the original file."""
    if report["index"] is None or trace.epoch_ns is None:
        return False
    stamp = trace.epoch_ns + round(report["time_s"] * 1e9)
    sec, nsec = divmod(stamp, 10**9)
    schema = {
        "type": "object",
        "properties": {
            "timestamp": {
                "type": "object",
                "properties": {"sec": {"type": "integer"}, "nsec": {"type": "integer"}},
            },
            "level": {"type": "integer"},
            "message": {"type": "string"},
            "name": {"type": "string"},
            "file": {"type": "string"},
            "line": {"type": "integer"},
        },
    }
    message = (
        f"First sustained mismatch on {report['channel']}. "
        f"{report['status']} ({report['survivors']} branches within gate)"
    )
    msg = dict(
        timestamp=dict(sec=sec, nsec=nsec),
        level=3,
        name="phys-bisect",
        file="",
        line=0,
        message=message,
    )
    with open(path, "xb") as f:
        w = Writer(f)
        w.start()
        sid = w.register_schema("foxglove.Log", "jsonschema", json.dumps(schema).encode())
        ch = w.register_channel("/phys/bisect", "json", sid)
        w.add_message(ch, stamp, json.dumps(msg).encode(), stamp)
        w.finish()
    return True


def field(obj, key):
    if isinstance(obj, dict) and key in obj:
        return obj[key]
    for part in key.split("."):
        if part.startswith("_"):
            raise ValueError("Only public fields are supported.")
        if part.isdecimal():
            obj = obj[int(part)]
        else:
            obj = obj[part] if isinstance(obj, dict) else getattr(obj, part)
    return obj


def read_mcap(path, topic=TOPIC, action="action", observed="observed"):
    times, u, y = [], [], []
    rig = "tracking"
    source = path.name
    decoders = {}
    with path.open("rb") as f:
        for schema, ch, msg in make_reader(f, validate_crcs=True).iter_messages(topics=[topic]):
            if ch.message_encoding == "json":
                row = json.loads(msg.data)
            elif ch.message_encoding == "cdr":
                from mcap_ros2.decoder import DecoderFactory

                if ch.id not in decoders:
                    decoders[ch.id] = DecoderFactory().decoder_for("cdr", schema)
                if not decoders[ch.id]:
                    raise ValueError("Expected a ROS 2 ros2msg schema.")
                row = decoders[ch.id](msg.data)
            else:
                raise ValueError(f"Unsupported message encoding {ch.message_encoding}")
            if ch.metadata.get("rig") == "pickplace":
                rig = "pickplace"
            if ch.metadata.get("rig") in ("pin-v1", "panda", "go2"):
                rig = ch.metadata["rig"]
                if ch.metadata.get("source", "").startswith("Synthetic / "):
                    source = ch.metadata["source"][:96]
            times.append(msg.log_time)
            u.append(field(row, action))
            y.append(field(row, observed))
    if not times:
        raise ValueError(f"No messages on {topic}. Specify --topic, --action and --observed.")
    return Trace([(t - times[0]) / 1e9 for t in times], u, y, source, times[0], rig)


def read_parquet(files, episode, action, observed, source):
    import pyarrow.parquet as pq

    rows = []
    for path in files:
        table = pq.read_table(
            path, columns=["timestamp", action, observed], filters=[("episode_index", "=", episode)]
        )
        rows.extend(table.to_pylist())
    if not rows:
        raise ValueError(f"No rows for episode {episode}.")
    rows.sort(key=lambda r: r["timestamp"])
    return Trace(
        [r["timestamp"] for r in rows],
        [r[action] for r in rows],
        [r[observed] for r in rows],
        f"{source} / episode {episode}",
    )


def hub(uri, episode, action, observed, revision):
    """Resolve a single v3 episode. Pin all files to the same commit and skip media."""
    import pyarrow.parquet as pq
    from huggingface_hub import HfApi, hf_hub_download

    repo = uri[5:]
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo):
        raise ValueError("Expected hf://owner/dataset")
    info = HfApi().dataset_info(repo, revision=revision)

    def fetch(name):
        return hf_hub_download(repo, name, repo_type="dataset", revision=info.sha)

    names = sorted(x.rfilename for x in info.siblings)
    for name in names:
        if not name.startswith("meta/episodes/") or not name.endswith(".parquet"):
            continue
        entries = pq.read_table(
            fetch(name),
            columns=["data/chunk_index", "data/file_index"],
            filters=[("episode_index", "=", episode)],
        ).to_pylist()
        if entries:
            chunk, part = int(entries[0]["data/chunk_index"]), int(entries[0]["data/file_index"])
            filename = f"data/chunk-{chunk:03d}/file-{part:03d}.parquet"
            return read_parquet(
                [fetch(filename)], episode, action, observed, f"{repo}@{info.sha[:12]}"
            )
    raise ValueError("No v3 episode metadata found for that episode.")


def load(source, *, episode=0, action="action", observed=None, topic=TOPIC, revision=None):
    source = str(source)
    if source.startswith("hf://"):
        return hub(source, episode, action, observed or "observation.state", revision)
    path = Path(source)
    if path.is_dir() or path.suffix.lower() == ".parquet":
        files = sorted((path / "data").glob("**/*.parquet")) if path.is_dir() else [path]
        return read_parquet(files, episode, action, observed or "observation.state", path.name)
    observed = observed or "observed"
    if path.suffix.lower() == ".mcap":
        return read_mcap(path, topic, action, observed)
    if path.suffix.lower() == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        return Trace(
            [float(r["time_s"]) for r in rows],
            [[float(r[k]) for k in action.split(",")] for r in rows],
            [[float(r[k]) for k in observed.split(",")] for r in rows],
            path.name,
        )
    if path.suffix.lower() == ".json":
        data = json.loads(path.read_text(encoding="utf-8"))
        rig = data["rig"] if data.get("rig") in ("pin-v1", "panda", "go2") else "tracking"
        return Trace(data["time_s"], data[action], data[observed], path.name, rig=rig)
    raise ValueError("Use .mcap, .csv, .json, a LeRobot directory, .parquet or hf://owner/dataset.")


def video(reference, observed, color, radius):
    """Paired, fixed-camera colored fiducial screen. Refuse missing detections."""
    import cv2

    if not re.fullmatch(r"#?[0-9a-fA-F]{6}", color) or not 1 <= radius <= 255:
        raise ValueError("Use a hex RGB color and a radius from 1 to 255.")
    rgb = np.array(list(bytes.fromhex(color.lstrip("#")))[::-1])

    def track(filename):
        if not Path(filename).is_file():
            raise ValueError("Supply two local videos.")
        cap = cv2.VideoCapture(str(filename))
        fps = cap.get(cv2.CAP_PROP_FPS)
        pts = []
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                mask = cv2.inRange(
                    frame,
                    np.maximum(rgb - radius, 0).astype("uint8"),
                    np.minimum(rgb + radius, 255).astype("uint8"),
                )
                _, _, stats, centroids = cv2.connectedComponentsWithStats(mask)
                valid = np.flatnonzero(stats[1:, 4] >= 9) + 1
                if len(valid) != 1:
                    raise ValueError(f"Expected one marker at frame {len(pts)} in {filename}.")
                pts.append(centroids[valid[0]])
            if fps <= 0 or not pts:
                raise ValueError("No video or invalid FPS.")
            return np.asarray(pts), fps, frame_size(cap)
        finally:
            cap.release()

    def frame_size(cap):
        return cap.get(cv2.CAP_PROP_FRAME_WIDTH), cap.get(cv2.CAP_PROP_FRAME_HEIGHT)

    a, f, size = track(reference)
    b, g, s = track(observed)
    if len(a) != len(b) or abs(f - g) > 0.001 or size != s:
        raise ValueError("Videos need matching size, frame count and constant FPS.")
    return Trace(np.arange(len(a)) / f, a, b, Path(observed).name, rig="video")
