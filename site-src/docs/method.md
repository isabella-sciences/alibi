# From a late encoder to a testable explanation

## Panda insertion

The [Panda model](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/panda/model.xml) uses a seven-joint arm, two finger slides and a rigidly attached square tool. The 28 mm tool moves into a 42 mm slot with a rim at z = 198 mm. Nominal side clearance is 7 mm. The hand carries the tool directly. There is no modeled grip failure or force-limited insertion controller. Gravity compensation, contact parameters, friction and the actuator model all affect the result.

The reference motion turns joint 1 through 1.56 rad from 320 to 910 ms. Joints 4 and 6 drive descent and retraction. We simulate 1,001 samples from 0 through 2 s, including the initial state. At 300 ms, before excitation, each candidate restores the nominal full physics state. A crossing before the fork is unresolved. Joint commands have a common history up to the fork in this fixture.

| J1 intervention | Sixteen settings, inclusive |
| --- | --- |
| Command delay | 40 to 640 ms by 40 ms, holding the initial value for negative times |
| First-order time constant | 45 to 720 ms by 45 ms, exponential update each step |
| Travel | 6 to 96% of commanded displacement by 6 percentage points |
| Slew rate | 0.215 to 3.440 rad/s by 0.215 rad/s |

Seed 17 adds independent Gaussian observation noise after simulation. The scales are 0.00018 rad per revolute joint, 20 μm per finger, 80 μm per tip coordinate and 0.18 N on tip load. These are also the residual denominators. The 240 ms delay has fit RMS 0.991 and tail RMS 1.010 in normalized units. The observed load first crosses 2 N at 1,220 ms. The mismatch starts at 348 ms and can be confirmed at 352 ms. The 872 ms interval is measured retrospectively from the start of that run. Fitting uses later samples.

The displayed normal load comes from a [MuJoCo touch site](https://mujoco.readthedocs.io/en/stable/XMLreference.html#sensor-touch). Arrows use the first passing branch in fit order. We rotate each [contact force](https://mujoco.readthedocs.io/en/stable/APIreference/APIfunctions.html#mj-contactforce) into world coordinates, orient it toward the instrumented body and sum the forces per tool or foot. The origin is weighted by contact normal force. Arrow length is capped for visibility. Labels show summed normal load, which can differ from the length of the resultant including friction. These are simulator quantities.

## Numerical sensitivity

The independent [intervention sweep](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/sweep.py) reuses the same open-loop command history. It changes the J1 delay every 2 ms from zero through 240 ms. Maximum tip depth is 198 mm minus minimum tip-center height. **Reach** requires at least 30 mm at any one instant. **Contact** requires peak reported normal load above 2 N. A trial can satisfy both. This criterion says nothing about dwell, alignment, subsequent extraction or damage.

| Physics step | Last sampled delay with no contact | Largest sampled delay reaching the goal | Peak at 98 ms | Depth at 98 ms |
| --- | ---: | ---: | ---: | ---: |
| [2 ms](https://github.com/isabella-sciences/alibi/blob/main/docs/panda-sweep.csv) | 76 ms | 98 ms | 833.93 N | 31.99 mm |
| [1 ms](https://github.com/isabella-sciences/alibi/blob/main/docs/panda-1ms-sweep.csv) | 74 ms | 96 ms | 852.80 N | 28.57 mm |

Both runs use 500 Hz commands. The finer run holds every command for two integration steps, recomputes its checkpoint at 300 ms and scores every physics step. The [independent audit](https://github.com/isabella-sciences/alibi/blob/main/tools/timestep.py) starts from reset and tests six fixed delays at four integration steps. The [24 results](https://github.com/isabella-sciences/alibi/blob/main/docs/timestep.csv) include 0.5 and 0.25 ms. At 98 ms, depth still changes by more than 1 mm between the two finest steps. No convergence or hardware accuracy is claimed. Contact transients can change both timing and amplitude.

Sweep JSON uses `sweep` and, for Panda, `fine_sweep`. Each row's `index` is expressed on the original 2 ms timeline, so half-integers represent intermediate 1 ms samples. The browser interpolates poses at 10 ms spacing when playing a sweep and stores each exact extremum separately at float32 precision. The comparison film uses the original physics output at the chosen timestamps. The fit and tail gates always use the full sampling rate of the supplied log.

## Go2 stance

The [Go2 model](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/go2/model.xml) has a free base and twelve actuated joints. Position servos hold a fixed stance on a 20° incline. After a common settling interval the ground coefficient changes from 0.86 to 0.14 at 300 ms. The ground has contact priority 2. We test 0.01 through 0.64 by 0.01. This experiment isolates one parameter. It cannot distinguish a change in ground material from a change in foot material under another contact model.

The observations are base position, quaternion, twelve joint angles and four normal foot loads. Independent scales are 0.25 mm, 0.0001 per quaternion component, 0.0003 rad and 0.25 N. The first mismatch is on the right front load at 300 ms. Downhill displacement relative to nominal is `Δx cos(20°) − Δz sin(20°)`. It exceeds 10 cm at 608 ms. The [sweep](https://github.com/isabella-sciences/alibi/blob/main/docs/go2-sweep.csv) uses the largest relative displacement after the fork. Coefficients 0.36 and 0.37 produce 18.65 and 8.50 cm respectively.

Both robots use adapted [MuJoCo Menagerie models](https://github.com/google-deepmind/mujoco_menagerie/tree/c78175e250ba36b0c131b8886bdce64eb77bb22a). The renderer uses separate simplified surfaces. Collision geometry and sensor definitions come from the simulation XML. See the [model notice](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/models/NOTICE) and [build steps](https://github.com/isabella-sciences/alibi/blob/main/docs/development.md).

## Cartesian comparison rig

The [MJCF](https://github.com/isabella-sciences/alibi/blob/main/alibi_robotics/pin.xml) describes a gravity-compensated Cartesian carriage with two slide joints, a rectangular 16 mm pin and a 20 mm slot. The model is deliberately small enough to audit. The housing, jaws, fasteners and table are visual geometry. They do not add collision pairs. The measured force channel is the Z actuator force. A wrist load cell would require its own model.

The controller issues a smooth 44 mm traverse followed by a 77 mm descent and retraction. Samples are spaced 2 ms apart. We record the state before each integration step and the sensor output for that step. The reference dataset uses Gaussian measurement noise with scales of 45 μm on both slides and 0.12 N on the drive. The default seed is 17. No simulation uses the supplied observation array as its control input.

## Residual and onset

For sample i and channel c, form the residual `r[i,c] = (observed[i,c] - predicted[i,c]) / scale[c]`. A sample exceeds tolerance if the largest absolute normalized residual exceeds four. This can be a different channel at each sample. The reported channel is the largest contributor at the start.

## Why a prefix search?

Instantaneous disagreement can disappear. Binary search on the raw Boolean sequence could jump over an earlier event. Instead, mark the end of every complete three-sample run, then take the cumulative OR. The predicate “has a complete run occurred by this sample?” is monotone. Binary search finds its first true index. Subtract two to recover the onset.

Computing residuals and prefix flags takes O(NC) time and stores O(N) flags. Bisection takes O(log N) probes. For offline data a linear first-match scan is also valid. The probe sequence exposes which prefixes would have triggered an alarm. It does not reduce the cost of reading the original recording or running the nominal simulation.

## Cartesian and custom forks

The Cartesian demo restores the nominal rest state at 300 ms, before any motion. If the initial commands are nonzero, the search starts at reset. Delayed controls include history before the checkpoint. We disable warm starts for the reference rig and pass the full physics state to [MuJoCo rollout](https://mujoco.readthedocs.io/en/stable/python.html#rollout). A bounded CPU thread pool evaluates homogeneous model variants in batches.

| Family | Sixteen settings |
| --- | --- |
| X command delay | 20 to 320 ms in 20 ms increments |
| Socket shift | −8 to −1 and +1 to +8 mm |
| Moving mass | 1.125 to 3 times nominal in 0.125 increments, with proportional inertia |
| X stiffness | 0.95 to 0.20 times nominal in 0.05 increments, with fixed damping |

Candidates change one setting each. For custom MJCF the grid instead tests consecutive delay multiples on individual actuators, in model order, up to 64 branches. The increment is the nearest whole number of steps to 20 ms, shortened for brief traces. The custom model starts at reset. These are open-loop tests. Commands after a hypothetical outcome are held fixed, so no claim is made about how a feedback policy would have reacted.

## Decision rule

Starting at the first mismatch, reserve the final 40% of samples, rounding the fit length down. Rank by the root mean square of normalized residuals pooled across all channels in the earlier window. Pass a candidate only when its fit and tail scores are each at most 2 and its fit score is below 80% of the nominal fit. The JSON field `rmse` contains per-channel tail error in original units. The robot viewer lists candidates under **Scores**. In the signal viewer the sidebar shows the best fit per family, with bars scaled by log(1 + fit RMS).

- **Within tolerance** means no persistent threshold crossing occurred.
- **Insufficient tail** means fewer than ten samples remain from onset.
- **Unresolved** means no tested candidate passed.
- **Compatible** means exactly one did.
- **Ambiguous** means several did.

Gates are engineering tolerances. They do not represent p-values or calibrated confidence. A tail from the same episode shares trajectory history and noise assumptions with the fit window. Multiple candidate checks further limit statistical interpretation. For a stronger test use fresh, independently synchronized runs.

## The masked fault

In the regression sweep, a 200 ms delay with a +5 mm socket shift produces a trace compatible with a delay alone. The pin remains blocked in both cases. The three measured channels cannot reveal the second change. A separate measurement of the fixture center could resolve this. By contrast, a 200 ms delay with twice the carriage mass rejects the whole single-change grid.

[Ten cases over eight noise seeds](https://github.com/isabella-sciences/alibi/blob/main/docs/benchmark.csv) exercise recovery and refusal. They share a generative model with the solver, so they measure software behavior under controlled perturbations. They say nothing about field accuracy.

| Synthetic intervention | Compatible candidates in each of eight runs |
| --- | ---: |
| Panda J1 delay of 240 ms | 1 |
| Go2 ground friction of 0.14 | 1 |
| Cartesian X delay of 240 ms | 1 |
| Socket shift of −5 mm | 12 |
| Mass multiplied by 2.5 | 3 |
| Stiffness multiplied by 0.4 | 1 |
| Delay plus doubled mass | 0 |
| Delay of 230 ms between grid points | 0 |
| Delay plus masked socket shift | 1 |
| Clean control | No onset |

## Related tools

[MuJoCo system identification](https://github.com/google-deepmind/mujoco/blob/main/python/mujoco/sysid/README.md) fits continuous parameters. [Isaac Sim system identification](https://docs.isaacsim.omniverse.nvidia.com/latest/robot_setup/ext_isaacsim_robot_setup_sysid.html) also supports real log replay and parameter estimation. [CaRE](https://arxiv.org/abs/2301.07690) studies robotic configuration faults through experiments. Here a fixed list of alternatives, every score, and the onset search travel together in a small local replay. If a grid is too coarse, use a fitted model and validate it on a separate trajectory.

## Parameters, and what changing them does

The defaults are not arbitrary, but they are choices, and each one moves the answer.

**Scales.** The scale is the denominator of every residual, so it sets what counts as a real disagreement. Too large and a genuine fault hides inside the tolerance; too small and sensor noise trips the threshold on the first sample. The Panda case uses 0.00018 rad per revolute joint, 20 micrometres per finger, 80 micrometres per tip coordinate and 0.18 N on tip load. The Go2 case uses 0.25 mm on base position, 0.0001 per quaternion component, 0.0003 rad on joints and 0.25 N on foot load. These are the numbers to replace first when you bring a real recording, because they describe the sensor, not the robot.

**Threshold and run length.** A sample is a mismatch when the largest normalised residual passes four, and a run is three consecutive mismatches. Raising the run length moves the onset later and costs sensitivity to short faults; lowering it to one lets a single spike start a hunt.

**The fork.** Robot candidates restore the nominal physics state at 300 ms, before any excitation. A mismatch that begins before the fork cannot be reproduced from it, so the result is reported as unresolved rather than silently attributed to the nearest candidate.

**The fit and tail split.** Candidates are ranked on the first 60 percent of the post-onset window and checked against the remaining 40 percent. Fewer than ten samples after the onset is reported as insufficient tail, which is a statement about the recording, not about the robot.

**The gates.** A candidate passes when its fit and tail scores are each at most 2 and its fit is below 80 percent of the nominal fit. Loosening either gate admits more candidates and turns compatible results into ambiguous ones; tightening them rejects the whole grid and turns real faults into unresolved results. Both directions are visible in the verdict, which is why the verdict is reported before the candidate.

**The grid.** Four families with sixteen settings each for the robot fixtures. A custom MJCF instead tests consecutive delay multiples on individual actuators, in model order, up to 64 branches, with the increment rounded to the nearest whole number of steps to 20 ms. A fault that falls between grid points produces an unresolved result; the fix is a fitted model validated on a separate trajectory, not a finer guess.

## Failure modes, in the order they usually bite

1. **Wrong units or semantics.** A torque command compared with a joint angle mismatches from the first sample, and the onset is meaningless. Check that both channels describe the same quantity before reading any verdict.
2. **Clock skew.** If the log stamps messages at receipt rather than at sample time, a delay family wins trivially and reports a lag that belongs to the middleware. A control recording with no known fault is the cheapest way to catch this.
3. **Scale too tight.** The onset lands on the first noisy sample, and the tail gate then rejects every candidate. Widen the scale to the sensor's real repeatability, not to what looks convincing.
4. **Fork after the fault.** A crossing before the fork is unresolved by construction. Move the fork earlier, or accept that this recording cannot support the test.
5. **Grid too coarse.** A 230 ms delay between grid points rejects the entire single-change grid even though the fault is real.
6. **Two changes at once.** The grid changes one setting at a time. A delay plus a doubled mass rejects everything, and a delay plus a masked socket shift reads as a delay alone, because three measured channels cannot see the second change.
7. **Simulator mismatch.** Synthetic fixtures measure software behaviour under controlled perturbations. They say nothing about field accuracy, and a result from one does not transfer to a real rig without an independent run.
