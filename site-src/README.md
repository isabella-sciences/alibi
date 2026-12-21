# Alibi website

The landing page lives in `docs/alibi-site/`. Zensical builds the documentation from `site-src/docs/`. The replay is the existing standalone export at `docs/index.html`.

Build and preview from the repository root.

```sh
uv run --no-project --with zensical==0.1.7 python site-src/build.py
python -m http.server 8000 --bind 127.0.0.1 --directory site-src/dist
```

Open `http://127.0.0.1:8000/`. The build serves the landing page at `/`, Zensical docs at `/docs/`, and the standalone gallery at `/replay/`. Older links with a `#case=…` fragment on the landing page go to the corresponding replay.

GitHub Actions publishes `site-src/dist/` to [GitHub Pages](https://isabella-sciences.github.io/alibi/). For Vercel, use the repository root as the project root. The root `vercel.json` uses the same build and output folder.

The Panda and Go2 previews were captured from the standalone gallery in Chrome WebGL 2 at rim contact and slip, respectively. The Foxglove image is the same capture used by the project README. Courier Prime is served locally from the supplied regular and bold font files, with its [SIL Open Font License](../docs/alibi-site/assets/courier-prime-OFL.txt).

To check the assembled page in Chrome, run `uv run --locked --extra dev python site-src/check_site.py`. It exercises both command selectors, compares all 16 displayed scores against the gallery, and checks the media controls and responsive layout.

## Landing page assets

To refresh the chart and example archive after a gallery or fixture change, run the following from the repository root.

```sh
uv run --locked --extra lerobot python site-src/prepare_examples.py
```

The chart uses the 16 Panda J1 delay paths in the offline gallery and the scores from the full-rate run. The browser selects a precomputed trial. It does not simulate dynamics. The pose sheet is a 4 × 4 grid of 736 × 536 WebGL 2 captures in row order from 40 to 640 ms. Each shows the recorded arm at 900 ms and the corresponding simulated pose in wireframe. Refresh the sheet alongside the chart if those poses change.

The file examples use the [Panda fixture](../examples/jam.mcap) and the [bundled LeRobot excerpt](../alibi_robotics/data/NOTICE). The archive includes the dataset license and a note describing the extraction. The photos behind the screenshots are a cropped, recolored treatment of [ISS073-E-248539](https://science.nasa.gov/earth/earth-observatory/sweeping-vistas-above-the-great-salt-lake-154632/) by the Expedition 73 crew, provided by NASA Johnson Space Center. The maintainer badge uses [Isabella Sciences’ favicon](https://www.isabellasciences.com/favicon-32x32.png). The GitHub mark comes from [Octicons](https://github.com/primer/octicons) with the license in the SVG.
