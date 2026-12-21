"""Assemble the landing page, offline replay, and Zensical documentation."""

import shutil
import subprocess
import sys
from pathlib import Path


def main():
    source = Path(__file__).resolve().parent
    gallery = source.parent / "docs"
    output = source / "dist"

    subprocess.run([sys.executable, "-m", "zensical", "build", "--clean"], cwd=source, check=True)
    if output.exists():
        if output.resolve() != output:
            raise ValueError(f"Refusing to remove redirected output directory: {output}")
        shutil.rmtree(output)

    shutil.copytree(gallery / "alibi-site", output, ignore=shutil.ignore_patterns("vercel.json"))
    shutil.copytree(source / "site", output / "docs")
    shutil.copyfile(output / "assets/alibi.svg", output / "docs/assets/alibi.svg")
    (output / "replay").mkdir()
    shutil.copyfile(gallery / "index.html", output / "replay" / "index.html")
    (output / ".nojekyll").touch()


if __name__ == "__main__":
    main()
