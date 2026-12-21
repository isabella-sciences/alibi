"""Exercise the offline gallery in Chrome and compare displayed link poses with MuJoCo."""

from pathlib import Path

import mujoco as mj
import numpy as np
from playwright.sync_api import sync_playwright

from alibi_robotics.articulated import model


def check_pose(page, key):
    m = model(key)
    d = mj.MjData(m)
    # The browser stores column-major matrices in an instance buffer. Compare the
    # observed pose and one interpolated branch, not just a screenshot of the UI.
    for row in (0, 1):
        result = page.evaluate(
            """({nbody,nq,row})=>{
          const {D,state,bones}=replay;
          const time=D.time[state.index];
          const hi=D.branchTime.findIndex(t=>t>=time), lo=hi-1;
          const f=(time-D.branchTime[lo])/(D.branchTime[hi]-D.branchTime[lo]);
          const q=row?D.paths[0][lo].map((a,k)=>a+(D.paths[0][hi][k]-a)*f):D.observed[state.index];
          return {q:q.slice(0,nq), matrix:[...bones.slice(row*256,row*256+16*nbody)]};
        }""",
            dict(nbody=m.nbody, nq=m.nq, row=row),
        )
        d.qpos[:] = result["q"]
        mj.mj_normalizeQuat(m, d.qpos)
        mj.mj_forward(m, d)
        matrix = np.array(result["matrix"]).reshape((-1, 4, 4)).transpose(0, 2, 1)
        np.testing.assert_allclose(matrix[:, :3, 3], d.xpos, atol=1e-6)
        np.testing.assert_allclose(matrix[:, :3, :3], d.xmat.reshape(-1, 3, 3), atol=1e-6)


def ready(page):
    for _ in range(200):
        if page.evaluate("!!window.ready"):
            return
        page.wait_for_timeout(100)
    raise AssertionError(page.locator("body").inner_text()[:320])


def click(p, key):
    xy = p.evaluate(
        """key=>{
        const b=replay.boxes().find(b=>b.key===key);
        if(!b)throw Error('Control unavailable: '+key);
        const [w,h]=replay.size();
        return [(b.x+b.w/2)*innerWidth/w,(b.y+b.h/2)*innerHeight/h];
    }""",
        key,
    )
    p.mouse.click(*xy)


def check():
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=[
                "--enable-gpu",
                "--ignore-gpu-blocklist",
                "--enable-unsafe-webgpu",
                "--enable-unsafe-swiftshader",
            ],
        )
        p = b.new_page(viewport={"width": 1440, "height": 810}, offline=True)
        p.set_default_timeout(15000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        p.on("request", lambda r: errors.append(r.url) if not r.url.startswith("file:") else None)
        page = Path("docs/index.html").resolve().as_uri()
        for case, key, flag in [
            (1, "panda", ""),
            (1, "panda", "&gl"),
            (9, "go2", ""),
            (9, "go2", "&gl"),
        ]:
            p.goto("about:blank")
            p.goto(page + f"#case={case}" + flag)
            ready(p)
            backend = p.evaluate("replay.engine")
            print(key, backend, flush=True)
            assert backend == ("WebGL 2" if flag else "WebGPU")
            assert p.evaluate("replay.state.swarm") == 0
            assert not p.evaluate("replay.state.detail")
            click(p, "Data")
            assert p.evaluate("replay.state.detail")
            click(p, "Data")
            click(p, "Swarm")
            assert p.evaluate("replay.state.swarm") == 64
            check_pose(p, key)
            click(p, "Contact" if key == "panda" else "Slip")
            assert p.evaluate("replay.state.index") == (610 if key == "panda" else 304)
            check_pose(p, key)
            click(p, "Mismatch")
            assert p.evaluate("replay.state.index") == (174 if key == "panda" else 150)
            for k in range(1, 6):
                p.keyboard.press(str(k))
                assert p.evaluate("replay.state.mode") == k - 1
            p.keyboard.press("ArrowRight")
            assert p.evaluate("replay.state.index") == (175 if key == "panda" else 151)
            click(p, "timeline")
            assert p.evaluate("replay.state.index") == 500
            click(p, "Scores")
            click(p, "Next")
            click(p, "row9")
            assert p.evaluate("replay.state.pick") == 9
            click(p, "Scores")
            click(p, "Swarm")
            click(p, "Filter")
            for _ in range(60):
                if p.evaluate("replay.state.swarm") == 1:
                    break
                p.wait_for_timeout(100)
            assert p.evaluate("replay.state.swarm") == 1
            click(p, "Sweep")
            assert p.evaluate("replay.state.sweep")
            click(p, "98 ms" if key == "panda" else "μ 0.36")
            j = 49 if key == "panda" else 35
            assert p.evaluate("replay.state.trial") == j
            if key == "panda":
                click(p, "1 ms step")
                assert p.evaluate("replay.state.fine")
                assert p.evaluate("replay.D.run.fine_sweep.rows[49].outcome") == "SHORT"
                p.keyboard.press("t")
                assert not p.evaluate("replay.state.fine")
            p.keyboard.press("ArrowRight")
            assert p.evaluate("replay.state.trial") == j + 1
            click(p, "Replay motion")
            p.wait_for_timeout(125)
            p.keyboard.press("Escape")
            assert p.evaluate("!replay.state.sweep && replay.state.swarm===1")
            assert p.evaluate("batches(replay.mesh,4,0,false).at(-1)[0]===7")
            click(p, "Blind test")
            click(p, "J1 delay" if key == "panda" else "μ 0.14")
            assert p.evaluate("replay.state.answer").startswith("MATCH")
            assert not errors, errors
        p.set_viewport_size({"width": 390, "height": 844})
        p.evaluate("window.onresize()")
        click(p, "Cases  ▾")
        with p.expect_navigation():
            click(p, "02   /   Blocked slot")
        p.locator("#modes button").first.wait_for()
        assert "12 plausible fits" in p.inner_text("#status")
        p.select_option("#cases", "7")
        p.locator("#flat").wait_for()
        assert "19 plausible fits" in p.inner_text("#status")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.select_option("#cases", "6")
        p.get_by_text("Within tolerance", exact=True).wait_for()
        p.select_option("#cases", "5")
        p.get_by_text("No fit", exact=True).wait_for()
        p.select_option("#cases", "1")
        p.locator("#instrument").wait_for()
        ready(p)
        click(p, "Blind test")
        click(p, "J1 travel")
        assert p.evaluate("replay.state.answer").startswith("BEST FIT")
        p.keyboard.press("d")
        click(p, "98 ms")
        click(p, "1 ms step")
        assert p.evaluate("replay.state.fine && replay.state.trial===49")
        click(p, "Back")
        p.goto("about:blank")
        p.goto(page + "#case=1&signals")
        p.locator("#flat").wait_for()
        assert "J1 delay 240 ms" in p.inner_text("#status")
        b.close()
        assert not errors, errors
        print(
            "Offline navigation, controls, matrices, five views, sweeps and mobile blind tests passed"
        )


if __name__ == "__main__":
    check()
