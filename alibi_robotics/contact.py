"""World-space force vectors on the best-fitting passing rollout."""

import mujoco as mj
import numpy as np

from .articulated import FORK, alter, grid, model, reference


def vectors(trace, r):
    key = trace.rig
    winner = next((b for b in r["branches"] if b["passed"]), None)
    if winner is None:
        return []
    setting = next(v for v in grid(key) if v[:2] == (winner["family"], winner["label"]))
    tr, ctrl = alter(key, trace.action, setting)
    nominal = model(key)
    states, _ = reference(key, trace.action)
    d = mj.MjData(tr)
    mj.mj_setState(tr, d, states[0, FORK], mj.mjtState.mjSTATE_FULLPHYSICS)
    pin = key == "panda"
    ids = [nominal.geom(name).id for name in (["pin"] if pin else ["FL", "FR", "RL", "RR"])]
    buf = np.zeros(6)
    result = [[] for _ in range(FORK)]
    for step in range(FORK, len(ctrl)):
        d.ctrl[:] = ctrl[step]
        mj.mj_step(tr, d)
        group = {}
        for j, cp in enumerate(d.contact):
            a, b = cp.geom
            if a not in ids and b not in ids:
                continue
            idx = ids.index(a if a in ids else b)
            mj.mj_contactForce(tr, d, j, buf)
            f = cp.frame.reshape(3, 3).T @ buf[:3] * (1 if b in ids else -1)
            total = group.setdefault(idx, np.zeros(7))
            total[:3] += cp.pos * buf[0]
            total[3:6] += f
            total[6] += buf[0]
        frame = []
        for idx, val in group.items():
            if val[6] > 0.01:
                val[:3] /= val[6]
                frame.append([idx, *val.round(6).tolist()])
        result.append(frame)
    return result
