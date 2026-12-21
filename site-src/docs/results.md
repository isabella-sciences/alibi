# Results

Every number on this page is generated from the CSVs in the repository. The tables below are transcriptions; the files themselves are the record, and the scripts that write them are in `tools/`.

- [benchmark.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/benchmark.csv) ,  ten scenarios, eight noise seeds each
- [timestep.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/timestep.csv) ,  24-run integration-step audit
- [episodes.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/episodes.csv) ,  50 LeRobot episodes
- [panda-sweep.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/panda-sweep.csv), [panda-1ms-sweep.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/panda-1ms-sweep.csv) ,  J1 delay sweep at two physics steps
- [go2-sweep.csv](https://github.com/isabella-sciences/alibi/blob/main/docs/go2-sweep.csv) ,  64 ground-friction coefficients

## Regression cases

Ten scenarios, eight independent noise seeds each, scored by the same solver that produced them. The last column is the held-out tail of the same recording, so it is a consistency check, not an independent test.

| Scenario | Injected change | Verdict | Passing candidates | Fit range | Held-out range |
| --- | --- | --- | ---: | ---: | ---: |
| Cartesian pin | X delay 240 ms | compatible | 1 | 0.98-1.04 | 0.97-1.03 |
| Socket shift | Socket shift -8 mm | ambiguous | 12 | 0.96-1.04 | 0.96-1.04 |
| Heavy carriage | Moving mass 2.5x | ambiguous | 3 | 0.97-1.03 | 0.97-1.04 |
| Weak drive | X stiffness 0.4x | compatible | 1 | 0.98-1.03 | 0.97-1.04 |
| Delay plus doubled mass | X delay 200 ms | unresolved | 0 | 5.50-5.63 | 8.37-8.47 |
| Clean control | none | within tolerance | 0 | ,  | ,  |
| Panda insertion | J1 delay 240 ms | compatible | 1 | 0.99-1.01 | 0.99-1.02 |
| Go2 slope | Ground friction μ 0.14 | compatible | 1 | 0.99-1.01 | 0.99-1.01 |
| Delay between grid points | X delay 240 ms | unresolved | 0 | 10.60-10.65 | 1.00-1.07 |
| Masked second change | X delay 200 ms | compatible | 1 | 0.98-1.04 | 0.97-1.03 |

Two of these are refusals, and they are the point of the table. A delay plus a doubled carriage mass rejects every single-change candidate, and a delay of 230 ms between grid points does the same. A masked second change is the opposite failure: it looks exactly like a delay, because the three measured channels cannot see a fixture that moved.

## Integration step

The same open-loop command history, the same six delays, four physics steps. `Contact` means peak normal load above 2 N; `Reach` means at least 30 mm of insertion depth at one instant.

| Physics step | J1 delay | Peak normal load | Max tip depth | Contact | Reach |
| ---: | ---: | ---: | ---: | :---: | :---: |
| 2 ms | 0 ms | 0.0 N | 37.74 mm | no | yes |
| 2 ms | 76 ms | 0.0 N | 37.74 mm | no | yes |
| 2 ms | 78 ms | 187.6 N | 37.72 mm | yes | yes |
| 2 ms | 98 ms | 833.9 N | 31.99 mm | yes | yes |
| 2 ms | 100 ms | 834.1 N | 29.49 mm | yes | no |
| 2 ms | 240 ms | 871.8 N | 0.68 mm | yes | no |
| 1 ms | 0 ms | 0.0 N | 37.71 mm | no | yes |
| 1 ms | 76 ms | 183.4 N | 37.71 mm | yes | yes |
| 1 ms | 78 ms | 188.5 N | 37.70 mm | yes | yes |
| 1 ms | 98 ms | 852.8 N | 28.57 mm | yes | no |
| 1 ms | 100 ms | 853.0 N | 24.57 mm | yes | no |
| 1 ms | 240 ms | 892.2 N | 0.92 mm | yes | no |
| 0.5 ms | 0 ms | 0.0 N | 37.70 mm | no | yes |
| 0.5 ms | 76 ms | 737.6 N | 37.68 mm | yes | yes |
| 0.5 ms | 78 ms | 737.7 N | 37.67 mm | yes | yes |
| 0.5 ms | 98 ms | 815.9 N | 25.15 mm | yes | no |
| 0.5 ms | 100 ms | 816.1 N | 19.80 mm | yes | no |
| 0.5 ms | 240 ms | 863.0 N | 0.89 mm | yes | no |
| 0.25 ms | 0 ms | 0.0 N | 37.69 mm | no | yes |
| 0.25 ms | 76 ms | 741.7 N | 37.68 mm | yes | yes |
| 0.25 ms | 78 ms | 812.2 N | 37.67 mm | yes | yes |
| 0.25 ms | 98 ms | 828.3 N | 23.91 mm | yes | no |
| 0.25 ms | 100 ms | 828.5 N | 18.04 mm | yes | no |
| 0.25 ms | 240 ms | 829.0 N | 0.80 mm | yes | no |

At 98 ms the reported peak load moves from 834 N to 828 N across the four steps and the depth moves from 31.99 mm to 23.91 mm. No convergence or hardware accuracy is claimed.

## LeRobot alignment

50 episodes, 11,939 rows. Best shift: four frames in 50 of 50. Passing candidates per episode: 13 to 20, median 16.

The direct calculation and the CLI screen agree on the winning shift in all 50 episodes, which is a check on the implementation, not on the robot: axes and episodes share a recording pipeline, and the 300 comparisons are dependent. Re-indexing training data on this evidence alone would introduce future information into a policy.

## Ground friction sweep

64 coefficients from 0.01 to 0.64 in 0.01 steps, one common state. 36 end beyond 10 cm of downhill displacement, 28 stay within it. The boundary sits between 0.36 (18.65 cm) and 0.37 (8.50 cm) in this model. A boundary that tight is a property of the fixture, the contact model and the sampling, not a measurement of the real ground.

## How to read these tables

`Verdict` is the decision-rule output, not a judgement about the robot. `Passing candidates` is how many settings in the single-change grid satisfied both gates; one means compatible, several means ambiguous, zero means unresolved. `Fit range` and `Held-out range` are the extremes across the eight seeds, in normalised units where 1 is the noise level. A fit near 1 means the candidate explains the recording about as well as the noise allows; a fit of 5 or 10 means it explains nothing.

The two refusal rows matter as much as the passing ones. `Delay plus doubled mass` rejects every candidate in the grid, and so does a delay placed between grid points. A tool that reported the nearest candidate for either of those would be confidently wrong, which is why the verdict has an unresolved state at all.

## Limits of this evidence

Every scenario here shares a generative model with the solver, so the tables measure software behaviour under controlled perturbations. They do not measure field accuracy, and they cannot: the observation noise, the physics and the candidate grid all come from the same place. The seeds are independent, which is why eight runs are worth tabulating, but the eight runs are not eight robots.

The LeRobot section is descriptive. It reports an alignment minimum in one dataset with a dominant pipeline, and a second pipeline with five episodes, which is enough to show the method transfers and not enough to generalise the number. Nothing here measures transport delay, motor response or task failure directly.
