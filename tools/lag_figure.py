"""Generate an accessible inline SVG from the full fixed-support calculation."""

from pathlib import Path

import numpy as np


def render(direct):
    scores = np.sqrt(np.mean(direct**2, axis=2))
    median = np.median(scores, axis=0)
    winner = int(median.argmin())
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="580" viewBox="0 0 1280 580">',
        "<title>Action and state alignment across 50 LeRobot episodes</title>",
        "<desc>Each thin line is the RMS error of one episode for nine shifts. The thick line shows the median. Error is lowest at four frames.</desc>",
        '<rect width="1280" height="580" rx="16" fill="#0c131b"/>',
    ]

    def label(s, x, y, size, color="#f4f7fc", font="sans-serif", anchor="start"):
        lines.append(
            f'<text x="{x}" y="{y}" font-size="{size}" font-family="{font}" fill="{color}" text-anchor="{anchor}">{s}</text>'
        )

    def px(i):
        return 91 + i * 88

    top = int(np.ceil(np.max(scores)))

    def py(v):
        return round(464 - 310 * v / top, 2)

    def curve(seq, color, opacity, width):
        coords = " ".join(f"{px(j)},{py(z)}" for j, z in enumerate(seq))
        lines.append(
            f'<polyline points="{coords}" fill="none" stroke="{color}" opacity="{opacity}" stroke-linejoin="round" stroke-width="{width}"/>'
        )

    label("PHYS-BISECT   /   LEROBOT   /   50 EPISODES", 52, 56, 19, "#ff8147", "monospace")
    label("How far apart are action and state?", 50, 110, 40)
    for v in range(0, top + 1, 2):
        lines.append(f'<path d="M91 {py(v)}h704" stroke="#263543"/>')
        label(str(v), 65, py(v) + 6, 17, "#96abba", "monospace", "end")
    for j in range(9):
        label(str(j), px(j), 497, 19, "#ccd8e4", "monospace", "middle")
    for row in scores:
        curve(row, "#689cc7", 0.27, 1.4)
    curve(median, "#f6f8fa", 1, 3.5)
    lines.append(f'<circle cx="{px(winner)}" cy="{py(median[winner])}" r="9" fill="#ff7238"/>')
    label("Shift applied to action  /  frames", 443, 550, 20, "#a5b4c6", "sans-serif", "middle")
    label("MEDIAN RMS   /   LOGGED UNITS", 873, 168, 18, "#a0b3c6", "monospace")
    label(f"{median[0]:.2f} → {median[winner]:.2f}", 871, 243, 54)
    label(f"Minimum at {winner} frames", 873, 295, 29, "#ff8147")
    label("133 ms at 30 Hz", 873, 330, 23, "#bfd0de")
    label("Timing alone cannot separate", 873, 428, 22)
    label("control response from clock", 873, 460, 22)
    label("or logging offsets.", 873, 492, 22)
    lines.append("</svg>")
    Path("docs/media/lag.svg").write_text("\n".join(lines) + "\n", encoding="utf-8")
