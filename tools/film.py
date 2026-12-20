"""Render choreographed views of real simulation poses using the offline viewer."""

import argparse
import base64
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
    command = ["uvx", "--from", ".", "alibi", f"examples/{log}.mcap"]
    env = dict(os.environ, PYTHONUTF8="1")
    env.pop("PYTHONPATH", None)
    captured = subprocess.run(
        command, capture_output=True, text=True, encoding="utf-8", env=env, check=True
    )
    html_path = Path(captured.stdout.split("  Replay    ")[1].strip().removeprefix("file:///"))
    if os.name != "nt":
        html_path = Path("/") / html_path
    from urllib.parse import unquote

    html_path = Path(unquote(str(html_path)))
    with tempfile.TemporaryDirectory(dir=out.parent) as folder, sync_playwright() as pw:
        file = Path(folder) / "replay.html"
        source = Path(__file__).with_name("film.js").read_text(encoding="utf-8")
        page = html_path.read_text(encoding="utf-8")
        file.write_text(
            page.replace("</body>", "<script>" + source + "</script></body>"),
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
            for t in [0.1, 0.93, 1.84, 3.4, 4.8, 5.8, 7.8, 9.8, 11.3, 12.77, 14.7]:
                (out.parent / f"frame{int(t * 10)}.jpg").write_bytes(frame(t, "wide"))
            (out.parent / "cover.png").write_bytes(frame(0, "card", True))
            viewport(540, 960)
            for t in [0.86, 4.2, 7.4, 10.7, 14.2]:
                (out.parent / f"short{int(t * 10)}.jpg").write_bytes(frame(t, "tall"))
        elif fmt in ("card", "portrait", "dog"):
            viewport(1920, 1080)
            out.write_bytes(frame(0, fmt, True))
        else:
            w, h = (1080, 1920) if fmt == "tall" else (864, 486) if fmt == "loop" else (1920, 1080)
            viewport(w, h)
            length = 9 if go else 10 if fmt == "loop" else 15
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
