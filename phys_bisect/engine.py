"""Search a monotone prefix predicate, then compare fixed hypotheses on two windows."""

import math
from dataclasses import dataclass

import numpy as np


@dataclass
class Trace:
    t: np.ndarray
    action: np.ndarray
    observed: np.ndarray
    source: str
    epoch_ns: int | None = None
    rig: str = "tracking"

    def __post_init__(self):
        self.t = np.asarray(self.t, dtype=float)
        if self.t.ndim != 1 or not 12 <= len(self.t) <= 1_000_000:
            raise ValueError("Supply 12 to 1,000,000 samples.")
        if not np.all(np.isfinite(self.t)) or np.any(np.diff(self.t) <= 0):
            raise ValueError("Timestamps must be finite and strictly increasing.")
        self.t = self.t - self.t[0]
        for field in ("action", "observed"):
            values = np.asarray(getattr(self, field), dtype=float)
            if values.ndim == 1:
                values = values[:, None]
            if (
                values.ndim != 2
                or len(values) != len(self.t)
                or not values.shape[1]
                or not np.all(np.isfinite(values))
            ):
                raise ValueError(f"Invalid {field} matrix. Check dimensions and finite values.")
            setattr(self, field, values)


def locate(errors, threshold=4.0, sustain=3):
    """Return the start of the first complete run, even if the signal later recovers."""
    if not math.isfinite(threshold) or threshold <= 0 or not 1 <= sustain <= len(errors):
        raise ValueError("Use a positive finite threshold and a valid run length.")
    # Prefix counts allow O(1) tests for runs ending at each sample.
    counts = np.r_[0, np.cumsum(np.asarray(errors) > threshold)]
    complete = counts[sustain:] - counts[:-sustain] == sustain
    prefix = np.maximum.accumulate(complete)
    steps = []
    lo, hi = 0, len(prefix)
    while lo < hi:
        mid = (lo + hi) // 2
        steps.append([mid + sustain - 1, bool(prefix[mid])])
        if prefix[mid]:
            hi = mid
        else:
            lo = mid + 1
    return (lo if lo < len(prefix) else None), steps


def score(arr):
    return float(np.sqrt(np.mean(np.square(arr))))


def compare(
    trace,
    baseline,
    scale,
    channels,
    predict,
    *,
    threshold=4.0,
    sustain=3,
    gate=2.0,
    display_samples=(),
):
    """predict(onset) yields a checkpoint index and (family, value, trajectory) triples."""
    scale = np.asarray(scale, float)
    if (
        not np.all(np.isfinite(scale))
        or np.any(scale <= 0)
        or not math.isfinite(gate)
        or gate <= 0
        or scale.shape != (trace.observed.shape[1],)
    ):
        raise ValueError("Provide one positive scale per observation and a positive gate.")
    if baseline.shape != trace.observed.shape or not np.all(np.isfinite(baseline)):
        raise ValueError("The nominal model must predict every channel at every sample.")
    residual = (trace.observed - baseline) / scale
    severity = np.abs(residual).max(axis=1)
    i, steps = locate(severity, threshold, sustain)
    n = len(severity)
    result = dict(
        schema="phys-bisect/1",
        source=trace.source,
        rig=trace.rig,
        samples=n,
        duration_s=float(trace.t[-1]),
        median_dt_s=float(np.median(np.diff(trace.t))),
        channels=channels,
        scale=scale.tolist(),
        threshold=threshold,
        sustain=sustain,
        gate=gate,
        probes=steps,
        index=i,
        time_s=None if i is None else float(trace.t[i]),
        channel=None if i is None else channels[int(np.argmax(abs(residual[i])))],
        status="within tolerance",
        branches=[],
        checkpoint=None,
        split=None,
        peak=float(severity.max()),
        survivors=0,
    )
    arrays = dict(
        time=trace.t,
        observed=trace.observed,
        nominal=baseline,
        error=severity,
        action=trace.action,
        best=baseline,
        predictions=[],
    )
    if i is None:
        return result, arrays
    if n - i < 10:
        result["status"] = "insufficient tail"
        return result, arrays
    k = i + int(0.60 * (n - i))
    checkpoint, candidates = predict(i)
    result.update(
        checkpoint=checkpoint,
        checkpoint_s=float(trace.t[checkpoint]),
        split_s=float(trace.t[k]),
        split=k,
        nominal_fit=score(residual[i:k]),
        nominal_test=score(residual[k:]),
    )
    # Retain only visualization samples for losing branches on long logs.
    stride = max(1, int(np.ceil(n * trace.observed.shape[1] / 1600)))
    preview = np.unique(
        np.r_[
            np.arange(0, n, stride), n - 1, checkpoint, i, k, np.asarray(display_samples, dtype=int)
        ]
    )
    arrays["preview_indices"] = preview
    best_fit = math.inf
    rows = []
    for name, label, arr in candidates:
        if not np.all(np.isfinite(arr)):
            raise ValueError(f"Non-finite prediction for {name} {label}")
        r = (arr - trace.observed) / scale
        fit, test = score(r[i:k]), score(r[k:])
        # Independent predeclared gates. Do not pick the winner on test data.
        passed = fit <= gate and test <= gate and fit < 0.8 * result["nominal_fit"]
        if fit < best_fit:
            best_fit, arrays["best"] = fit, arr
        rows.append(
            (
                dict(
                    family=name,
                    label=label,
                    fit=fit,
                    test=test,
                    passed=passed,
                    rmse=np.sqrt(np.mean((arr[k:] - trace.observed[k:]) ** 2, axis=0)).tolist(),
                ),
                arr[preview],
            )
        )
    rows.sort(key=lambda pair: pair[0]["fit"])
    arrays["predictions"] = [row[1] for row in rows]
    result["branches"] = [row[0] for row in rows]
    survivors = sum(row[0]["passed"] for row in rows)
    result.update(
        survivors=survivors,
        status="unresolved" if not survivors else "compatible" if survivors == 1 else "ambiguous",
    )
    return result, arrays


def tracking(trace, scale=None, **options):
    """Empirical screen only. Requires paired, same-unit targets and measurements."""
    if trace.action.shape != trace.observed.shape:
        raise ValueError("Pair equal-size action/state vectors in common units or use --model.")
    if scale is None and trace.rig == "pickplace":
        scale = [2.0] * 6
    if scale is None:
        # A range-relative tolerance is descriptive, not a sensor noise estimate.
        scale = np.maximum(np.ptp(np.vstack([trace.action, trace.observed]), axis=0) * 0.01, 1e-6)
    t = trace.t

    dt = np.median(np.diff(t))

    def predict(i):
        def branches():
            for j in range(1, min(len(t) // 3 + 1, 17)):
                delay = j * dt
                pred = np.column_stack([np.interp(t - delay, t, x) for x in trace.action.T])
                yield "Time shift", f"{delay * 1000:.2f} ms", pred
            for j in range(1, 17):
                tau = j * dt / 2
                pred = trace.action.copy()
                for k, alpha in enumerate(-np.expm1(-np.diff(t) / tau), 1):
                    pred[k] = pred[k - 1] + alpha * (trace.action[k - 1] - pred[k - 1])
                yield "First order", f"{tau * 1000:.2f} ms", pred

        return 0, branches()

    labels = (
        ["X [px]", "Y [px]"]
        if trace.rig == "video"
        else [f"Axis {j}" for j in range(trace.action.shape[1])]
    )
    if trace.rig == "pickplace":
        labels = ["Pan", "Lift", "Elbow", "Wrist flex", "Wrist roll", "Gripper"]
    return compare(trace, trace.action, scale, labels, predict, **options)
