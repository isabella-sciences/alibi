"""Build one offline gallery containing only fixture data."""

from pathlib import Path

from alibi_robotics.export import html, payload
from alibi_robotics.io import recorded
from alibi_robotics.physics import analyze, example


def main():
    cases = []
    for i, (key, title, answer) in enumerate(
        [
            ("pin-insertion", "Panda  /  Rim strike", "J1 delay"),
            ("shifted-socket", "02   /   Blocked slot", "Socket shift"),
            ("heavy-carriage", "03   /   Overshoot", "Moving mass"),
            ("weak-drive", "04   /   Slow traverse", "X stiffness"),
            ("double-fault", "05   /   Two changes", None),
            ("clean", "06   /   Control", None),
            ("pickplace-0", "07   /   LeRobot  •  0", None),
            ("pickplace-3", "08   /   LeRobot  •  3", None),
            ("go2-slip", "Go2  /  Slip", None),
            ("cartesian-pin", "10   /   Cartesian", "X delay"),
        ]
    ):
        tr = recorded(key) if key.startswith("pickplace") else example(key)
        report, arrays = analyze(tr)
        if tr.rig in ("panda", "go2"):
            import csv

            from alibi_robotics.sweep import add_sweep

            add_sweep(tr, report, arrays)
            for label, name in (("sweep", tr.rig), ("fine_sweep", tr.rig + "-1ms")):
                if label in report:
                    rows = report[label]["rows"]
                    with Path("docs", f"{name}-sweep.csv").open(
                        "w", encoding="utf-8", newline=""
                    ) as fp:
                        writer = csv.DictWriter(fp, fieldnames=rows[0].keys(), lineterminator="\n")
                        writer.writeheader()
                        writer.writerows(rows)
        data = payload(report, arrays)
        cases.append(dict(id=str(i + 1), title=title, answer=answer, **data))
    output = Path("docs/index.html")
    source = html({"cases": cases})
    notice = Path("alibi_robotics/data/NOTICE").read_text(encoding="utf-8")
    license_text = Path("alibi_robotics/data/LICENSE-2.0.txt").read_text(encoding="utf-8")
    output.write_text(
        source + "\n<!--\n" + notice + "\n" + license_text + "\n-->\n",
        encoding="utf-8",
        newline="\n",
    )
    print(output, output.stat().st_size)


if __name__ == "__main__":
    main()
