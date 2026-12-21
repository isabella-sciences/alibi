# A four-frame shift in 50 pick-and-place episodes

Does a command in row i best match the state in the same row? We checked all 11,939 rows across 50 episodes of [lerobot/svla_so101_pickplace](https://huggingface.co/datasets/lerobot/svla_so101_pickplace/tree/f641879e22172be7e8161d5e6c1503c2d2feb657). The data card and metadata supply six joint channels at 30 Hz. We use the logged units without converting them into angles.

![RMS discrepancy from 0 to 8 frames, with 50 episode curves and a median curve](https://raw.githubusercontent.com/isabella-sciences/alibi/main/docs/media/lag.svg)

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
uv run alibi demo pickplace-0 --open
```

The first command regenerates the [episode table](https://github.com/isabella-sciences/alibi/blob/main/docs/episodes.csv), chart and five compressed numerical excerpts. The first two commands fetch public Parquet data at pinned revisions. No video download is required. The offline demo uses the [attributed excerpts](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/data/NOTICE). The episode table reports zero-based axis numbers in the order pan, lift, elbow, wrist flex, wrist roll and gripper.

## What would falsify this

Three measurements would change the conclusion, and none of them is in the repository yet.

- An independent transport-delay measurement on the same rig, taken at the driver rather than at the middleware, showing a lag that is not four frames. The current result is an alignment observation, so a measured delay that disagrees would move it from "the data is shifted by four frames" to "the data is shifted by four frames for a reason we have not identified".
- A second dataset from a different vendor pipeline where the minimum is not at four frames. One dataset with a dominant pipeline is a weak base for a general claim, and the second pipeline included here has only five episodes.
- A re-indexing experiment that measures policy success before and after the shift. If re-indexed training does not change outcomes, the alignment finding is interesting but not actionable, and the warning about future information stands.

## What the numbers do not support

The 300 episode-axis comparisons are dependent, because the axes and episodes share a recording pipeline and a controller. The median error falling from 5.50 to 1.57 is a description of this dataset at 30 Hz, not an estimate of a population parameter. Absolute error magnitudes are in logged units and should not be compared across encodings: the second pipeline's episode 0 reports 4.047 at four frames and 4.049 at five, which is close enough that the winner there is a coin toss rather than a finding.
