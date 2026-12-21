"""Pair two Panda interventions, using the offline player and full-rate simulation poses."""

import argparse
import base64
import copy
import subprocess
from pathlib import Path

import numpy as np
from playwright.sync_api import sync_playwright

from alibi_robotics.articulated import alter, controls, start_state
from alibi_robotics.physics import simulate


def trials():
    cmd = controls("panda")
    for substeps in (1, 2):
        for delay in (98, 100):
            m, actions = alter("panda", cmd, ("J1 delay", "", delay))
            variant = copy.copy(m)
            variant.opt.timestep /= substeps
            _, y = simulate(
                [variant], start_state("panda"), [np.repeat(actions, substeps, axis=0)], 1
            )
            data = y[0]
            yield dict(
                ms=delay,
                factor=substeps,
                path=data.tolist(),
                peak=np.maximum.accumulate(data[:, 12]).tolist(),
            )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("out", type=Path)
    p.add_argument("--proof", action="store_true")
    args = p.parse_args()
    args.out.parent.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel="chrome",
            args=["--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(offline=True, viewport={"width": 960, "height": 1080})
        page.goto(Path("docs/index.html").resolve().as_uri() + "#case=1&gl&sweep=98")
        for _ in range(150):
            if page.evaluate("!!window.ready"):
                break
            page.wait_for_timeout(100)
        assert page.evaluate("!!window.ready")
        page.evaluate(
            Path(__file__).with_suffix(".js").read_text(encoding="utf-8").strip().removesuffix(";"),
            list(trials()),
        )

        def render(i):
            return base64.b64decode(page.evaluate("(i)=>window.pair(i)", i).split(",")[1])

        if args.proof:
            for i in [0, 65, 120, 193, 260, 316, 432, 450, 500, 624]:
                args.out.with_name(f"pair{i}.jpg").write_bytes(render(i))
        else:
            args.out.with_suffix(".jpg").write_bytes(render(425))
            args.out.with_name("one-millisecond.jpg").write_bytes(render(616))
            cmd = [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "image2pipe",
                "-framerate",
                "60",
                "-vcodec",
                "mjpeg",
                "-i",
                "-",
                "-an",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-threads",
                "4",
                "-preset",
                "fast",
                "-crf",
                "16",
                "-movflags",
                "+faststart",
                str(args.out),
            ]
            with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
                for i in range(660):
                    proc.stdin.write(render(i))
                    if i % 120 == 0:
                        print(i, "/ 660", flush=True)
                proc.stdin.close()
                if proc.wait():
                    raise RuntimeError("FFmpeg failed")
        browser.close()


if __name__ == "__main__":
    main()
