"""Capture the real local browser viewport and replay a fresh, unmodified CLI transcript."""

import argparse
import base64
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    p = argparse.ArgumentParser()
    p.add_argument(
        "variant", choices=["wide", "tall", "go2", "card", "dog", "loop", "portrait", "proof"]
    )
    p.add_argument("out", type=Path)
    args = p.parse_args()
    out = args.out.resolve()
    out.parent.mkdir(exist_ok=True, parents=True)
    go = args.variant in ("go2", "dog")
    log = "slip" if go else "jam"
    command = ["uvx", "--from", ".", "phys-bisect", f"examples/{log}.mcap"]
    env = dict(os.environ, PYTHONUTF8="1")
    env.pop("PYTHONPATH", None)
    captured = subprocess.run(
        command, capture_output=True, text=True, encoding="utf-8", env=env, check=True
    )
    transcript = captured.stdout.split("  Replay    ")[0].rstrip()
    html_path = Path(captured.stdout.split("  Replay    ")[1].strip().removeprefix("file:///"))
    if os.name != "nt":
        html_path = Path("/") / html_path
    from urllib.parse import unquote

    html_path = Path(unquote(str(html_path)))
    with tempfile.TemporaryDirectory(dir=out.parent) as folder, sync_playwright() as pw:
        file = Path(folder) / "replay.html"
        init = (
            "window.command="
            + json.dumps(" ".join(command))
            + ";window.transcript="
            + json.dumps(transcript)
            + ";"
        )
        source = Path(__file__).with_name("film.js").read_text(encoding="utf-8")
        page = html_path.read_text(encoding="utf-8")
        file.write_text(
            page.replace("</body>", "<script>" + init + source + "</script></body>"),
            encoding="utf-8",
        )
        browser = pw.chromium.launch(
            channel="chrome",
            args=["--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
        )
        tab = browser.new_page()
        tab.on("pageerror", lambda e: print("ERROR", e, flush=True))
        tab.goto(file.as_uri() + "#gl&capture")
        for _ in range(120):
            if tab.evaluate("!!window.ready"):
                break
            tab.wait_for_timeout(100)
        assert tab.evaluate("!!window.ready")
        print(tab.evaluate("replay.engine"), flush=True)

        def viewport(w, h):
            tab.set_viewport_size({"width": w, "height": h})
            tab.evaluate("window.onresize()")

        def frame(t, variant, still=False):
            url = tab.evaluate("o=>recordFrame(o)", dict(time=t, variant=variant, still=still))
            return base64.b64decode(url.split(",")[1])

        fmt = args.variant
        if fmt == "proof":
            viewport(960, 540)
            for t in [0.1, 0.93, 1.84, 2.68, 5.51, 7.8, 9.8, 11.3, 12.77, 14.12, 15, 16.8, 17.85]:
                (out.parent / f"frame{int(t * 10)}.jpg").write_bytes(frame(t, "wide"))
            (out.parent / "cover.png").write_bytes(frame(0, "card", True))
            viewport(540, 960)
            for t in [0.86, 5.57, 9.04, 12.75, 16.51]:
                (out.parent / f"short{int(t * 10)}.jpg").write_bytes(frame(t, "tall"))
        elif fmt in ("card", "portrait", "dog"):
            viewport(1920, 1080)
            out.write_bytes(frame(0, fmt, True))
        else:
            w, h = (1080, 1920) if fmt == "tall" else (864, 486) if fmt == "loop" else (1920, 1080)
            viewport(w, h)
            length = 9 if go else 12 if fmt == "loop" else 18
            fps = 12 if fmt == "loop" else 60
            cmd = [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "image2pipe",
                "-framerate",
                str(fps),
                "-vcodec",
                "mjpeg",
                "-i",
                "-",
                "-an",
                "-c:v",
                "libx264",
                "-threads",
                "4",
                "-preset",
                "veryfast",
                "-crf",
                "17",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(out),
            ]
            start = time.time()
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            try:
                for i in range(length * fps):
                    t = i / fps
                    if not go:
                        # Send real viewer input at edit boundaries. Pin the camera and
                        # simulation sample per frame to remove browser scheduling jitter.
                        norm = 1.5 if fmt == "loop" else 1
                        if i == round(2.15 * fps / norm):
                            tab.mouse.move(0.61 * w, h - h * 0.126)
                            tab.mouse.down()
                        if 2.15 < t * norm < 3.16:
                            u = (t * norm - 2.15) / 1.01
                            tab.mouse.move(w * (0.61 - 0.436 * u * u * (3 - 2 * u)), h - h * 0.126)
                        if i == round(3.16 * fps / norm):
                            tab.mouse.up()
                        for sec, key in [
                            (0.67, "3"),
                            (2.36, "1"),
                            (6.65, "s"),
                            (9.94, "f"),
                            (13.75, "2"),
                            (14.52, "4"),
                            (15.15, "1"),
                            (15.76, "b"),
                        ]:
                            if i == round(sec * fps / norm):
                                tab.keyboard.press(key)
                        if i == round(17.21 * fps / norm):
                            pt = tab.evaluate(
                                """()=>{const b=replay.boxes().find(b=>b.key==='J1 delay');if(!b)return null;const [w,h]=replay.size();return [(b.x+b.w/2)/w*innerWidth,(b.y+b.h/2)/h*innerHeight]}"""
                            )
                            if pt:
                                tab.mouse.click(*pt)
                    proc.stdin.write(frame(t, fmt))
                    if i % 120 == 0:
                        print(i, length * fps, round(time.time() - start, 2), flush=True)
            finally:
                proc.stdin.close()
                if proc.wait() != 0:
                    raise RuntimeError("FFmpeg export failed")
        browser.close()


if __name__ == "__main__":
    main()
