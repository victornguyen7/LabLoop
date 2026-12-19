# LabLoop

**Proposes which experiments to run next, so a lab finds good conditions in tens of
experiments instead of thousands.**

A scientist defines the variables and their ranges. LabLoop suggests a batch of
conditions, the scientist runs them and enters the results, and the model updates and
proposes the next batch. Each round narrows the search.

Self-driving labs are held back by "high costs, complex infrastructure and limited
accessibility" ([*Nature Synthesis*, 2026][ns]); the University of Toronto's
Acceleration Consortium alone holds a [$200M grant][ac] for the field. LabLoop is the
decision layer on its own, for labs that have the hands but not the robot.

Christmas Final Hack 2026 · Track T02 AI for Science.

## Prior art, and what is actually new here

Bayesian optimisation for reaction conditions is established, and **this project does
not claim the algorithm.** GP + expected improvement + batch diversity is textbook.

The closest existing tool is **[EDBO+][edbo]** (Doyle lab, UCLA) — open source,
multi-objective, EI by default, and it already ships a no-code web app needing no
install. It comes from the same lab that produced the Dreher–Doyle dataset this
project benchmarks against.

The difference is the execution layer, not the mathematics:

> **EDBO+ chooses conditions. LabLoop choreographs a plate.**

EDBO+'s output is a list of conditions. LabLoop's is an executable bench plan — plate
map, well assignments, automatically inserted positive and negative controls, total
reagent volumes, a printable sheet, and a timestamped record of predictions against
measurements. Three things follow from that and are not claimed by the algorithm:
batching that matches how a plate is actually run, controls a scientist did not have
to remember, and an audit trail.

Specifically **not** claimed: being first to no-code BO (EDBO+'s web app got there),
being first to human-in-the-loop BO (the literature got there), or any novelty in the
acquisition function.

[ns]: https://www.nature.com/articles/s44160-026-01053-0
[ac]: https://acceleration.utoronto.ca/news
[edbo]: https://github.com/doyle-lab-ucla/edboplus

## The boundary

The system has one hard rule: an oracle stands in for the lab, and the model may only
learn what the oracle hands back.

```
Oracle (dataset / bench / simulator)   ← ground truth, sealed
        │  .run(idx) → readouts              one call = one experiment
        ▼
Observed set   starts at ~5 points, grows by batch_size per round
        │
        ▼
GP surrogate   refit from scratch each round on the observed set only
        │
        ▼
Acquisition    expected improvement + diversity filter
        │
        ▼
Bench plan     the batch of conditions, exported as CSV
```

`oracle.calls` is the experiment budget counter and the number in the headline result.
If the model were fitted on the whole dataset it would already know the optimum and the
benchmark would prove nothing, so the boundary is enforced in code.

**The no-leakage rule.** The feature matrix is built over the full condition space up
front — knowing which conditions exist is fair, since a chemist knows their reagent
shelf. Knowing their outcomes is not. Only `Oracle.run()` touches the outcome column.

## Layout

| Module | What it holds |
| --- | --- |
| `space.py` | `Variable`, `ConditionSpace` — the candidate pool and its feature matrix |
| `oracle.py` | `DatasetOracle`, `ManualOracle`, `SimulatorOracle`, `AssayOracle` behind one interface |
| `objectives.py` | Z-prime and signal-to-background: what the loop is told to maximise |
| `surrogate.py` | The GP, refit each round |
| `acquisition.py` | Ranking, expected improvement, diversity filter, space-filling seed design |
| `policies.py` | `labloop`, `random`, `greedy` — the only thing the baselines change |
| `campaign.py` | The suggest → observe → refit loop, with an auditable history |
| `benchplan.py` | Plate maps with controls, CSV and printable export |
| `datasets/` | Dataset replay: the Dreher–Doyle and Pfizer HTE tables |
| `benchmark.py` | The policy sweep over many seeds, the curves, repeatability, the noise study |

The interface lives in `frontend/` (Next.js). See `frontend/README.md`.

## Getting started

```bash
uv sync
uv run labloop-fetch-data          # downloads the HTE source files
uv run pytest

uv run labloop-benchmark --seeds 20 --rounds 10  # the benchmark, to exports/
uv run labloop-benchmark --objective zprime --repeat 8   # assay quality + repeatability
uv run labloop-benchmark --noise-levels 0 2 5 10 20   # the failure mode
uv run python scripts/export_ui_data.py         # data for the interface

cd frontend && npm install && npm run dev       # the interface
```

## Results

Every policy runs through the identical loop against the identical sealed oracle;
only how the batch is chosen differs. 20 seeds, 80 experiments, batch 8.

**Dreher-Doyle Buchwald-Hartwig**, 3,955 conditions:

| policy | best yield | reached within 5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| **labloop** | **99.0 +/- 1.6** | **19/20** | **34** |
| greedy | 97.6 +/- 3.6 | 17/20 | 40 |
| random | 92.9 +/- 5.4 | 9/20 | >80 |

A full factorial screen of this space is 3,955 reactions, so 34 experiments is a
99.1% reduction. On the Pfizer Suzuki-Miyaura screen (5,760 conditions) the median is
26 experiments, 20/20 seeds -- but there **labloop ties greedy** (99.17 vs 99.16) and
only random trails. That problem is easy enough that exploration buys nothing.

### Assay quality, not raw signal

Yield is the wrong objective for an assay: the loudest condition is not the most
usable one. `--objective zprime` optimises the Z-prime factor,
`1 - 3(sd_pos + sd_neg) / |mean_pos - mean_neg|`, computed from four replicate
positive and negative control wells per condition -- which is what makes the controls
on the bench plan load-bearing rather than decorative.

| policy | best Z-prime | reached within 5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| **labloop** | **0.876 +/- 0.024** | **19/20** | **19** |
| greedy | 0.868 +/- 0.028 | 17/20 | 20 |
| random | 0.850 +/- 0.056 | 16/20 | 22 |

**Stated plainly: this readout is simulated.** Every published HTE table here measures
each condition exactly once, so there is no real-data Z-prime to replay. The condition
space is real, the control replicates are not. The yield benchmark above is the one
that rests on published measurements.

Two independent hidden surfaces drive it -- a signal window and a variability surface
-- so the best assay is deliberately not the loudest condition: on the full pool the
Z-prime optimum is 0.91 at a mid-signal condition, while the highest-signal condition
scores 0.72. An optimiser chasing raw signal walks straight past it.

Curves here are scored against the true control distributions, not the measured
Z-prime. A Z-prime estimated from four replicates overstates itself the same way a
noisy yield does -- measured, the mean best reads 0.956 against a true optimum of
0.912, which is impossible. Only the truth-scored curve is quoted.

### Repeatability

`--repeat 8` re-measures the best condition and reports the spread, which is the
measurement uncertainty a round-to-round gain has to beat:

```
Repeatability of the best condition (index 813, seed 0):
8 repeats, 0.883 +/- 0.023 zprime, range 0.075
```

On a noiseless dataset replay the spread is exactly zero, because the published table
holds one measurement per condition and there is nothing to re-measure. That is
reported rather than hidden -- it is why the noise study below injects a readout model.

Reporting note: experiments-to-target is a median over *all* seeds, with seeds that
never arrived counted as censored rather than dropped. Taking it over the arrivals
alone ranks random fastest, because its few lucky runs get credited and its failures
disappear.

### The failure mode

Measured, not asserted. The loop re-run against a noisy readout, scoring the
condition it would hand the scientist against ground truth:

| noise sd | reported | actual | overstated | campaigns claiming >100% |
| --- | --- | --- | --- | --- |
| 0 | 99.0 | 99.0 | 0.0 | 0/20 |
| 2 | 100.9 | 98.7 | 2.2 | **14/20** |
| 5 | 104.4 | 97.3 | 7.1 | 19/20 |
| 10 | 110.8 | 94.2 | 16.6 | 19/20 |
| 20 | 130.2 | 90.7 | 39.5 | 20/20 |

Keeping the best *measured* well selects for lucky error as well as genuine quality,
so at a realistic plate noise of sd 2, 14 of 20 campaigns report a physically
impossible yield. **The number on the screen is the thing that breaks, not the
condition found.** The loop overstates itself more than random does, because it
deliberately samples where values are high (+39.5 points at sd 20 against random's
+33.5), and its real advantage narrows from +6.2 at sd 0 to +3.2 at sd 10 -- but on
these runs it does not fall behind random anywhere up to sd 20.

A second known limitation: in the one-hot categorical feature space the GP posterior
standard deviation is near-saturated at 8-40 points (`median(sd) ~ max(sd)`), so
expected improvement ranks conditions almost identically to the predicted mean until
the model has ~50 points. That is why labloop and greedy stay close. Per-dimension
length scales (ARD) were tested and did not fix it.

A third, found while adding the above: ranking in a one-hot space is tie-dominated --
among the top 200 predicted means only ~77 values are distinct, because conditions the
kernel cannot tell apart get the same posterior. Ties are now broken by a seeded coin
toss in one shared `rank()`, so the benchmark reproduces run to run. Breaking them by
index instead looks tidier and is a silent cheat: the condition table is sorted by aryl
halide then ligand, and preferring the lower index moved the headline from a median of
48 experiments to 37 -- a gain bought from row order, not from the model. The 34 above
is from the unbiased tie-break.


## Data

Full-factorial high-throughput datasets have every condition combination measured, so
the oracle can return any requested condition.

| Dataset | Size | Source |
| --- | --- | --- |
| Dreher–Doyle Buchwald–Hartwig (C–N yield) | 3,955 reactions | [rxn4chemistry/rxn_yields](https://github.com/rxn4chemistry/rxn_yields) |
| Pfizer Suzuki–Miyaura (yield) | 5,760 reactions | same repo |

Raw files land in `data/raw/` and are not committed; `labloop-fetch-data` fetches them.

**Caveat, stated on the slide.** HTE datasets skew toward high-outcome experiments, and
while widely used as benchmarks these problems were not designed for condition
optimisation.

## Licence and attribution

The datasets are the work of their original authors (Ahneman et al., *Science* 2018;
Perera et al., *Science* 2018) and are redistributed here only as a download script.
