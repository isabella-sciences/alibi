import base64
import gzip
from pathlib import Path

import numpy as np
import pytest

from alibi_robotics.articulated import FORK, example_robot
from alibi_robotics.io import load
from alibi_robotics.physics import analyze
from alibi_robotics.sweep import interventions


@pytest.mark.parametrize(
    "case,file,onset,event,label,feet",
    [
        ("pin-insertion", "jam", 174, 610, "240 ms", 1),
        ("go2-slip", "slip", 150, 304, "μ 0.14", 4),
    ],
)
def test_mcap_and_force_reconstruction(case, file, onset, event, label, feet):
    t = load(Path("examples") / (file + ".mcap"))
    generated = example_robot(case)
    assert t.rig == generated.rig
    np.testing.assert_allclose(t.action, generated.action, atol=1e-10)
    np.testing.assert_allclose(t.observed, generated.observed, atol=1e-5)
    r, a = analyze(t, workers=2)
    assert r["checkpoint"] == FORK
    assert r["index"] == onset and r["event_index"] == event
    assert r["lead_s"] == pytest.approx(0.002 * (event - onset))
    assert len(r["branches"]) == 64 and r["survivors"] == 1
    row = r["branches"][0]
    assert row["label"] == label and row["passed"]
    assert 0.97 < row["fit"] < 1.03 and 0.97 < row["test"] < 1.03
    vectors = a["mechanism"]["vectors"]
    assert len(vectors) == 1001
    sensed = a["best"][:, -feet:]
    reconstructed = np.zeros_like(sensed)
    for i, frame in enumerate(vectors):
        for contact in frame:
            reconstructed[i, contact[0]] = contact[-1]
    np.testing.assert_allclose(reconstructed[FORK:], sensed[FORK:], atol=1e-6)
    if case == "pin-insertion":
        assert vectors[event][0][-2] > 870  # world Z points up on the pin
        assert row["rmse"][-1] == pytest.approx(0.18, abs=0.001)
        assert not a["nominal"][:, -1].any()


def test_unrepresented_and_early_failure():
    t = example_robot("pin-insertion", setting=("J1 delay", "220 ms", 220))
    r, a = analyze(t)
    assert r["status"] == "unresolved"
    assert a["mechanism"]["vectors"] == []
    t.observed[12:15, 0] += 0.02
    r, a = analyze(t)
    assert r["index"] == 12 and not r["branches"]
    assert r["status"] == "unresolved"


@pytest.mark.parametrize(
    "substeps,transitions",
    [
        (1, [[76, 78], [98, 100]]),
        (2, [[74, 76], [96, 98]]),
    ],
)
def test_panda_sweep(substeps, transitions):
    summary, data = interventions(example_robot("pin-insertion"), substeps=substeps)
    assert summary["transitions"] == transitions
    assert summary["samples"] == 121
    assert data["shape"] == [121, 172, 12]
    decoded = gzip.decompress(base64.b64decode(data["poses"]))
    pose = np.frombuffer(decoded, dtype="<f4").reshape(data["shape"])
    depths = [r["depth_mm"] for r in summary["rows"]]
    np.testing.assert_allclose((0.198 - pose[:, -1, 11]) * 1000, depths, atol=5e-5)
    a, b = summary["rows"][49:51]
    assert round(a["peak_n"]) == round(b["peak_n"]) == (834 if substeps == 1 else 853)
    assert a["reach"] == (substeps == 1) and not b["reach"]
    assert a["depth_mm"] == pytest.approx(31.99 if substeps == 1 else 28.57, abs=0.01)


def test_go2_sweep():
    summary, data = interventions(example_robot("go2-slip"))
    assert data["shape"] == [64, 172, 19]
    assert summary["transitions"] == [[0.36, 0.37]]
    a, b = summary["rows"][35:37]
    assert a["displacement_m"] > 0.1 > b["displacement_m"]
