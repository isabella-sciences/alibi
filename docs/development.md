# Reproduce the build

Use Python 3.11 or newer. The reference build used CPython 3.13, MuJoCo 4.2.0 and Windows. The lockfile pins the checkout environment. The included models, numerical excerpts, viewer code and fixtures work locally.

```sh
uv sync --locked --all-extras
uv run --locked --all-extras pytest -q
uv run --locked --all-extras ruff check .
uv run --locked --all-extras ruff format --check .
uv build --wheel
```

## Experiments

```sh
uv run python -X utf8 tools/benchmark.py --seeds 8 > docs/benchmark.csv
uv run python tools/timestep.py
uv run python tools/gallery.py
uv run --extra dev python tools/check_viewer.py
```

The benchmark varies observation noise. The timestep audit reruns six delays at four physics rates with a fixed control rate. The gallery builder writes both Panda sweeps, the Go2 sweep and a standalone HTML file with eight synthetic cases and two attributed public episodes. It never reads private logs. Use a UTF-8 shell for CSV redirection.

Save `docs/index.html` and open it from disk. Useful URL fragments include `#case=1&blind`, `#case=1&sweep=98&step=1`, `#case=2&blind`, `#case=9&sweep=0.37` and `#case=1&signals`. The browser test uses installed Chrome with Playwright in offline mode. It checks controls and mobile navigation, compares rendered rigid transforms with MuJoCo, tests WebGPU and forced WebGL 2, and rejects external requests. It requires both APIs in that test browser.

Rebuild the small LeRobot excerpts and the alignment study from pinned remote datasets with the commands below. The second recording is used only for the [cross-check](study.md). The first command also accepts `--parquet PATH` for the pinned file.

```sh
uv run --extra lerobot python tools/real.py
uv run --extra lerobot python tools/crosscheck.py
```

## Model provenance

The wheel contains derived assets. To regenerate them, supply the [Menagerie tree at the recorded revision](https://github.com/google-deepmind/mujoco_menagerie/tree/c78175e250ba36b0c131b8886bdce64eb77bb22a) with both robot directories and their assets. Run these commands from the Alibi checkout.

```sh
git clone --filter=blob:none --no-checkout https://github.com/google-deepmind/mujoco_menagerie ../menagerie
git -C ../menagerie sparse-checkout set franka_emika_panda unitree_go2
git -C ../menagerie checkout c78175e250ba36b0c131b8886bdce64eb77bb22a
uv run python tools/prepare_models.py ../menagerie
uv run --with trimesh==5.2.5 --with scipy==1.18.1 --with fast-simplification==0.2.0 python tools/meshpack.py ../menagerie
```

The first script separates collision assets and adds the experiment fixtures, sensors and controls. The second simplifies visual surfaces and packs their link transforms into two compressed browser assets. Mesh ordering and antialiasing can vary by platform. Preserve [model notices](../alibi_robotics/models/NOTICE) and licenses when redistributing derivatives.

Regenerate the MCAP examples into a fresh directory and check the reports before replacing a fixture. The CLI protects existing MCAP files.

```sh
uv run python -c "from pathlib import Path; Path('out').mkdir(exist_ok=True)"
uv run alibi demo pin-insertion --save-mcap out/jam.mcap
uv run alibi demo go2-slip --save-mcap out/slip.mcap
uv run alibi demo cartesian-pin --save-mcap out/cartesian.mcap
```

## Films and README assets

Use installed Chrome and FFmpeg with libx264. Build the gallery first. Use a working directory at the root of the checkout.

```sh
uv run --extra dev python tools/film.py wide out/panda.mp4
uv run --extra dev python tools/film.py tall out/panda-vertical.mp4
uv run --extra dev python tools/film.py go2 out/go2-slip.mp4
uv run --extra dev python tools/film.py card out/social-card.png
uv run --extra dev python tools/film.py dog docs/media/go2.png
uv run --extra dev python tools/compare.py out/two-milliseconds.mp4
uv run python -c "from shutil import copyfile; copyfile('out/two-milliseconds.jpg','docs/media/threshold.jpg')"
ffmpeg -y -i out/panda.mp4 -filter_complex "[0:v]trim=0:2.4,setpts=PTS-STARTPTS[a];[0:v]trim=5.2:12,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0,fps=9,scale=680:382:flags=lanczos,split[v][p];[p]palettegen=max_colors=96:stats_mode=diff[pal];[v][pal]paletteuse=dither=none:diff_mode=rectangle" -loop 0 docs/media/replay.gif
ffmpeg -y -i out/go2-slip.mp4 -filter_complex "fps=12,scale=720:-1:flags=lanczos,split[v][p];[p]palettegen=max_colors=128:stats_mode=diff[pal];[v][pal]paletteuse=dither=none:diff_mode=rectangle" -loop 0 docs/media/go2-loop.gif
```

All four films are silent at 60 fps. The camera and captions are choreographed. The viewer supplies the simulation poses and WebGL 2 rendering. The Panda and Go2 films show accelerated, slowed and held moments from the simulation. The comparison film re-simulates the two delay settings, checks peak load and depth against the gallery and holds each maximum at its own timestamp. The last cut changes the integration step while keeping both command streams fixed.
