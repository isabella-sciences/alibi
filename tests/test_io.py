import json

import numpy as np
import pytest
from mcap.reader import make_reader

from alibi_robotics.cli import main
from alibi_robotics.export import save
from alibi_robotics.io import load, recorded, video, write_mcap
from alibi_robotics.physics import analyze, example


def test_mcap_roundtrip_and_marker(tmp_path):
    t = example("cartesian-pin")
    t.epoch_ns = 1_700_000_000_500_000_001
    path = tmp_path / "a.mcap"
    write_mcap(t, path)
    before = path.read_bytes()
    data = load(path)
    assert np.max(abs(data.observed - t.observed)) == 0
    r, a = analyze(data)
    save(data, r, a, tmp_path)
    assert path.read_bytes() == before
    with (tmp_path / "marker.mcap").open("rb") as f:
        schema, ch, msg = next(make_reader(f).iter_messages())
        assert schema.name == "foxglove.Log" and ch.topic == "/alibi/event"
        assert msg.log_time == t.epoch_ns + 382_000_000
        assert json.loads(msg.data)["timestamp"] == {"sec": 1700000000, "nsec": 882000001}
    with pytest.raises(FileExistsError):
        save(data, r, a, tmp_path)
    with pytest.raises(ValueError, match="No messages"):
        load(path, topic="wrong")


def test_ros2(tmp_path):
    Writer = pytest.importorskip("mcap_ros2.writer").Writer
    path = tmp_path / "robot.mcap"
    with Writer(str(path)) as w:
        schema = w.register_msgdef("robot_msgs/msg/Pair", "float64[] target\nfloat64[] position\n")
        for i in range(22):
            w.write_message(
                "/servo",
                schema,
                {"target": [i * 1.0], "position": [i * 0.8]},
                log_time=10**9 + i * 1000000,
            )
    t = load(path, topic="/servo", action="target", observed="position")
    assert t.action[3] == 3 and t.t[1] == 0.001


def test_csv(tmp_path):
    log = tmp_path / "trace.csv"
    log.write_text("time_s,u,v,a,b\n" + "".join(f"{i},0,1,2,3\n" for i in range(30)))
    t = load(log, action="u,v", observed="a,b")
    assert t.observed[0].tolist() == [2, 3]


def test_parquet(tmp_path):
    pa = pytest.importorskip("pyarrow")
    import pyarrow.parquet as pq

    path = tmp_path / "data/chunk-000"
    path.mkdir(parents=True)
    table = pa.table(
        {
            "episode_index": [1, 2] * 17,
            "timestamp": np.repeat(np.arange(17) * 0.1, 2),
            "observation.state": [[5, 6], [7, 8]] * 17,
            "action": [[1, 2], [3, 4]] * 17,
        }
    )
    pq.write_table(table, path / "file-000.parquet")
    t = load(tmp_path, episode=2)
    assert len(t.t) == 17 and t.observed[0].tolist() == [7, 8]
    with pytest.raises(ValueError):
        load(tmp_path, episode=4)


def test_paired_video(tmp_path):
    cv2 = pytest.importorskip("cv2")

    def movie(name, d):
        path = tmp_path / name
        out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 30, (120, 90))
        for i in range(34):
            frame = np.zeros((90, 120, 3), np.uint8)
            x = 10 + max(0, i - d) * 2
            frame[20:34, x : x + 14] = [0, 102, 255]
            out.write(frame)
        out.release()
        return path

    a, b = movie("a.avi", 0), movie("b.avi", 4)
    t = video(a, b, "ff6600", 45)
    r, _ = analyze(t, scale=[1, 1])
    assert r["branches"][0]["label"] == "133.33 ms"
    with pytest.raises(ValueError):
        video(a, b, "00ff00", 20)


def test_script_escape(tmp_path):
    t = example("clean")
    t.source = "</script><script>window.alert(42)</script>"
    file = save(t, *analyze(t), tmp_path)
    s = file.read_text(encoding="utf-8")
    assert t.source not in s and "\\u003c/script>" in s
    assert "connect-src 'none'" in s


def test_real_examples():
    for i in range(5):
        t = recorded(f"pickplace-{i}")
        r, _ = analyze(t)
        assert t.observed.shape[1] == 6 and r["status"] == "ambiguous"
        assert r["branches"][0]["label"] == "133.33 ms"


def test_cli(tmp_path, capsys):
    main(["demo", "pin-insertion", "--json", "--out", str(tmp_path)])
    r = json.loads(capsys.readouterr().out)
    assert r == json.loads((tmp_path / "report.json").read_text())
    assert r["survivors"] == 1
