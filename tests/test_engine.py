import numpy as np
import pytest

from alibi_robotics.engine import Trace, locate, tracking
from alibi_robotics.physics import PIN, Change, analyze, example


@pytest.mark.parametrize(
    "x,k,expected",
    [
        ([5, 5, 5, 0, 0], 3, 0),
        ([0, 5, 0, 0, 5, 5, 5, 0], 3, 4),
        ([4, 4, 5, 5], 3, None),
        ([5, 0, 0, 0], 1, 0),
        ([1, 2, 5, 5], 2, 2),
        ([4] * 12, 2, None),
    ],
)
def test_locate(x, k, expected):
    assert locate(x, 4, k)[0] == expected


def test_reference_agreement():
    rng = np.random.default_rng(1)
    for n in range(1, 125):
        y = rng.integers(0, 9, n)
        k = min(n, 4)
        first = next((j for j in range(n - k + 1) if min(y[j : j + k]) > 4), None)
        assert locate(y, 4, k)[0] == first


def test_timing_validation():
    for t in [np.zeros(12), np.arange(10), [np.nan] + list(range(11))]:
        with pytest.raises(ValueError):
            Trace(t, t, t, "bad")
    for s in (0, float("nan"), -1):
        with pytest.raises(ValueError):
            tracking(Trace(np.arange(20), np.arange(20), np.arange(20), "bad"), scale=[s])


@pytest.mark.parametrize(
    "case,status",
    [
        ("cartesian-pin", "compatible"),
        ("shifted-socket", "ambiguous"),
        ("heavy-carriage", "ambiguous"),
        ("weak-drive", "compatible"),
        ("double-fault", "unresolved"),
        ("clean", "within tolerance"),
    ],
)
def test_cases(case, status):
    t = example(case)
    r, a = analyze(t, workers=2)
    assert r["status"] == status
    if case == "clean":
        assert not r["branches"]
        return
    assert len(r["branches"]) == len(a["predictions"]) == 64
    assert 0 < r["checkpoint"] < r["index"] < r["split"]
    if case == "cartesian-pin":
        assert r["index"] == 191 and r["time_s"] == 0.382
        assert r["branches"][0]["label"] == "240 ms"
        assert r["branches"][0]["rmse"][2] == pytest.approx(0.11252, abs=0.001)
        assert r["survivors"] == 1
        assert t.t[np.flatnonzero(t.observed[:, 1] < -0.054)[0]] == 0.982


def test_parallel_agreement():
    t = example("cartesian-pin")
    a = analyze(t, workers=1)[0]
    b = analyze(t, workers=4)[0]
    assert a == b


def test_no_invented_fit_for_off_grid_delay():
    r, _ = analyze(example(change=Change(delay_ms=230)))
    assert not r["survivors"]


def test_masking_is_possible():
    # A second change that leaves all observables invariant can evade the gate.
    r, _ = analyze(example(change=Change(delay_ms=200, offset_mm=5)))
    assert r["survivors"] == 1 and r["branches"][0]["label"] == "200 ms"


def test_custom_mjcf_delay():
    t = example("cartesian-pin")
    r, _ = analyze(t, scale=[0.000045, 0.000045, 0.12], model_path=PIN)
    assert r["rig"] == "custom" and r["branches"][0]["label"] == "240 ms"
    assert r["branches"][0]["family"] == "Actuator 0"
    with pytest.raises(ValueError, match="scale"):
        analyze(t, model_path=PIN)
    t.t[5] += 0.0001
    with pytest.raises(ValueError, match="Resample"):
        analyze(t)


def test_short_tail():
    x = np.zeros(30)
    y = x.copy()
    y[-4:] = 1
    r, _ = tracking(Trace(np.arange(30), x, y, "tail"), [0.1])
    assert r["status"] == "insufficient tail"
    assert not r["branches"]


def test_tail_can_reject_good_fit():
    x = np.sin(np.arange(100))
    y = np.r_[x[0], x[:-1]]
    y[75:] += 9
    r, _ = tracking(Trace(np.arange(100), x, y, "broken"), [0.05])
    assert r["branches"][0]["fit"] < 1e-6
    assert r["status"] == "unresolved"
