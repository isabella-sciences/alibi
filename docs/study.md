# A four-frame shift in 50 pick-and-place episodes

Does a command in row i best match the state in the same row? We checked all 11,939 rows across 50 episodes of [lerobot/svla_so101_pickplace](https://huggingface.co/datasets/lerobot/svla_so101_pickplace/tree/f641879e22172be7e8161d5e6c1503c2d2feb657). The data card and metadata supply six joint channels at 30 Hz. We use the logged units without converting them into angles.

![RMS discrepancy from 0 to 8 frames, with 50 episode curves and a median curve](media/lag.svg)

## Two calculations

1. In each episode compare observation i with action i − d for d from zero through eight frames. Score all shifts on exactly the same observation rows, from the ninth sample through the end. Pool squared errors across axes and samples, then take the square root. Repeat per axis. No interpolation, onset threshold or simulator enters this calculation.
2. Independently run the CLI tracking screen with two logged units per channel as the scale. Search time shifts and first-order responses on the post-onset window. This is a sensitivity check on the calculation, using the same data.

The fixed-support minimum was at four frames in **50 of 50 episodes** and **300 of 300 episode-axis pairs**. Four frames at 30 Hz correspond to roughly 133 ms. The median pooled error fell from 5.50 to 1.57 logged units. The CLI also ranked four frames first in all 50 episodes. Yet between 13 and 20 candidates passed both gates in each episode, with a median of 16.

| Shift in frames | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Median RMS | 5.50 | 4.30 | 3.13 | 2.06 | **1.57** | 2.05 | 3.05 | 4.21 | 5.40 |

The rows come from a single dataset. Axes and episodes can share a recording pipeline. The 300 comparisons are dependent. This is a descriptive observation about alignment, with no independent measurement of transport delay, motor response or task failure. Re-indexing the training data on this evidence alone could introduce future information into a policy.

## A second recording pipeline

We repeated the direct calculation on episodes 0 through 4 of [mohsinarf/so101_pick_blue_cube_into_tray](https://huggingface.co/datasets/mohsinarf/so101_pick_blue_cube_into_tray/tree/1ba30676bf22502233f2ab6be8a6730de8e3ae24). Four episodes preferred four frames and one preferred five. In episode 0 the errors at four and five frames were 4.047 and 4.049 in that dataset's units. Their proximity shows why a winning index needs context. Absolute error magnitudes should not be compared across different encodings.

## Reproduce

```sh
uv run --extra lerobot python tools/real.py
uv run --extra lerobot python tools/crosscheck.py
uv run phys-bisect demo pickplace-0 --open
```

The first command regenerates the [episode table](episodes.csv), chart and five compressed numerical excerpts. The first two commands fetch public Parquet data at pinned revisions. No video download is required. The offline demo uses the [attributed excerpts](../phys_bisect/data/NOTICE). The episode table reports zero-based axis numbers in the order pan, lift, elbow, wrist flex, wrist roll and gripper.
