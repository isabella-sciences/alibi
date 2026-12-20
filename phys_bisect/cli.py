"""Command line entry point. Use --json for the stable report schema."""

import argparse
import json
import sys
import webbrowser
from datetime import datetime
from pathlib import Path

from .export import save
from .io import RECORDED, TOPIC, load, recorded, video, write_mcap
from .physics import CASES, analyze, example


def parser():
    p = argparse.ArgumentParser(
        prog="phys-bisect",
        description="Find sustained mismatch. Test alternative trajectories.",
        epilog="Examples: phys-bisect demo pin-insertion | phys-bisect trace.mcap --open | phys-bisect demo list",
    )
    p.add_argument("source", help="demo, video, foxglove, mcp, a recording, or hf://owner/dataset")
    p.add_argument("case", nargs="?", help="demo name or observed video")
    p.add_argument("--out", type=Path, help="new report directory")
    p.add_argument("--open", action="store_true", help="open the exported replay")
    p.add_argument("--json", action="store_true", help="report only on stdout")
    p.add_argument("--save-mcap", type=Path, help="export demo telemetry as MCAP")
    p.add_argument("--episode", type=int, default=0)
    p.add_argument("--revision", help="Hugging Face commit, tag or branch")
    p.add_argument("--topic", default=TOPIC)
    p.add_argument("--action", default="action")
    p.add_argument("--observed", help="state field name or CSV column list")
    p.add_argument("--model", type=Path, help="trusted local MJCF, reset state at sample zero")
    p.add_argument("--scale", help="comma-separated channel scales, in logged units")
    p.add_argument("--threshold", type=float, default=4)
    p.add_argument("--sustain", type=int, default=3)
    p.add_argument("--gate", type=float, default=2)
    p.add_argument("--workers", type=int)
    p.add_argument("--seed", type=int, default=17)
    p.add_argument("--reference", type=Path, help="aligned reference clip for video mode")
    p.add_argument("--color", default="ff6600", help="fiducial RGB hex")
    p.add_argument("--radius", type=int, default=45)
    p.add_argument("--root", type=Path, default=Path.cwd(), help="allowed local MCP directory")
    p.add_argument(
        "--sweep", action="store_true", help="Add a task-level intervention sweep for Panda or Go2"
    )
    return p


def summary(r):
    print(f"phys-bisect    {r['source']}    /    {r['samples']:,} samples    /    {r['rig']}")
    if r["rig"] in ("tracking", "video", "pickplace"):
        print("Paired signal screen only. Check channel alignment, scale and timing.")
    print(
        f"  {len(r['probes'])} prefix probes    |    {r['sustain']} consecutive samples above {r['threshold']:g} scales"
    )
    for index, crossed in r["probes"]:
        stamp = f"{index * 2:4d} ms" if r["rig"] in {"panda", "go2"} else f"#{index:5d}"
        print(f"    prefix {stamp}    {'CROSSED' if crossed else 'clear'}")
    if r["index"] is not None:
        print(f"  First mismatch    {r['time_s'] * 1000:9.3f} ms    {r['channel']}")
    if r.get("event_index") is not None and r["rig"] == "panda":
        print(f"  First contact     {r['event_index'] * 2:9d} ms")
    if r.get("event_index") is not None and r["rig"] == "go2":
        print(f"  10 cm downhill    {r['event_s'] * 1000:9.0f} ms")
    for sweep in (r.get("sweep"), r.get("fine_sweep")):
        if sweep is None:
            continue
        print(
            f"  Sweep at {sweep['step_ms']:g} ms step, {sweep['samples']} settings of {sweep['parameter']}"
        )
        for a, b in sweep["transitions"]:
            print(f"    Outcome changes between {a} and {b}")
    if r["branches"]:
        print(
            f"\n  {len(r['branches'])} alternatives          fit RMS    tail RMS    gate {r['gate']:g}"
        )
        seen = set()
        for row in r["branches"]:
            if row["family"] in seen:
                continue
            seen.add(row["family"])
            label = row["family"] + " " + row["label"]
            print(
                f"  {label:25s} {row['fit']:9.3f}   {row['test']:9.3f}    "
                + ("pass" if row["passed"] else "reject")
            )
    print(f"\n  {r['status'].upper()}    {r['survivors']} of {len(r['branches'])} branches passed")
    if r["survivors"] == 1:
        row = next(b for b in r["branches"] if b["passed"])
        print(f"  {row['family']} {row['label']}    |    holdout from {r['split_s']:.3f} s")


def main(argv=None):
    p = parser()
    args = p.parse_args(argv)
    try:
        if args.source == "mcp":
            from .agent import serve

            return serve(args.root)
        if args.source == "foxglove":
            from .agent import foxglove

            return foxglove()
        if args.source == "demo":
            available = ("pin-insertion", "go2-slip", *CASES, *RECORDED)
            if args.case == "list":
                print("\n".join(available))
                return
            if args.case and args.case not in available:
                p.error("Choose " + ", ".join(available))
            trace = (
                recorded(args.case)
                if args.case in RECORDED
                else example(args.case or "pin-insertion", args.seed)
            )
            if args.save_mcap:
                write_mcap(trace, args.save_mcap)
        elif args.source == "video":
            if not args.case or not args.reference:
                p.error("video observed.mp4 --reference expected.mp4")
            trace = video(args.reference, args.case, args.color, args.radius)
        else:
            if args.case:
                p.error("Unexpected second argument")
            trace = load(
                args.source,
                episode=args.episode,
                action=args.action,
                observed=args.observed,
                topic=args.topic,
                revision=args.revision,
            )
        scale = [float(x) for x in args.scale.split(",")] if args.scale else None
        report, arrays = analyze(
            trace,
            scale=scale,
            model_path=args.model,
            workers=args.workers,
            gate=args.gate,
            sustain=args.sustain,
            threshold=args.threshold,
        )
        if args.sweep:
            from .sweep import add_sweep

            add_sweep(trace, report, arrays, args.workers)
        directory = args.out or Path("replays") / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        file = save(trace, report, arrays, directory)
        if args.json:
            print(json.dumps(report, allow_nan=False))
        else:
            summary(report)
            print(f"  Replay    {file.resolve().as_uri()}")
        if args.open:
            webbrowser.open(file.resolve().as_uri())
    except ImportError as exc:
        p.error(f"{exc}. Install the matching extra [lerobot], [ros2], [video] or [agent].")
    except (
        ValueError,
        OSError,
        KeyError,
        IndexError,
        TypeError,
        AttributeError,
        RuntimeError,
    ) as exc:
        p.error(str(exc))
    except Exception as exc:
        print(f"phys-bisect: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(2) from exc
