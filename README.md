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

## Bring your own experiment

The datasets below are the evidence. They are not the product. For a scientist with
no dataset, a run definition says what can be varied and what "better" means, a CSV
says what has been run so far, and the output is the next plate:

```bash
uv run labloop-suggest --run run.json --results round1.csv --out plan.csv
```

`run.json` is the experiment and the goal:

```json
{
  "title": "Amide coupling optimisation",
  "description": "4-aminopyridine + benzoic acid, 0.1 mmol, 24 h.",
  "objective": {"name": "yield", "unit": "%", "direction": "maximise", "target": 85},
  "batch_size": 8,
  "variables": [
    {"name": "temperature", "kind": "continuous", "low": 20, "high": 80, "steps": 7},
    {"name": "equiv_base",  "kind": "continuous", "low": 1.0, "high": 3.0, "steps": 5},
    {"name": "catalyst", "kind": "categorical", "levels": ["HATU", "EDC", "T3P", "none"]},
    {"name": "solvent",  "kind": "categorical", "levels": ["DMF", "MeCN", "THF"]}
  ]
}
```

`round1.csv` is one row per experiment already run, with the objective as a column:

```csv
temperature,equiv_base,catalyst,solvent,yield
20,1.0,HATU,DMF,31.4
50,2.0,HATU,DMF,58.9
80,3.0,T3P,THF,66.5
47,2.1,T3P,DMF,61.8
```

Out comes the report and a plate map of conditions that have *not* been run:

```
Goal: maximise yield %, target 85 %
Entered: 8 experiments
Best so far: 66.5 % at temperature=80.0, equiv_base=3.0, catalyst=T3P, solvent=THF
Still 18.5 % short of the target.
The model's current best guess over the whole space is 54.8 +/- 17 % at ... (already run)

ROUND 2 — Plate 1, Columns 2-3         Generated 13:48, Dec 19
Well  temperature  equiv_base  catalyst  solvent        Predicted
A2    70.0         3.0         T3P       THF      52.99 +/- 17.52
B2    80.0         2.5         T3P       THF      51.33 +/- 18.10
...
Controls: G2 = negative control (blank)   H2 = positive control (reference)
```

Four things worth knowing about that path:

- **Nothing is invented.** The oracle is `ManualOracle`: the scientist is the ground
  truth and the model only ever learns a number they typed back in.
- **The plan is not history.** A proposal is never filed as though it had been run.
  Results arrive, then the round exists.
- **`minimise` works** (impurity, cost, time). The loop maximises internally, so the
  sign is flipped on the way in and back on the way out; every number shown to a human
  is in the scientist's own units.
- **Your data is not quietly edited.** An off-grid value is snapped to the nearest grid
  point, because refusing a 47 C row when the grid holds 50 throws away a real
  experiment. A value *outside* the declared range is refused instead of clamped, since
  a 800 C row is a typo that would otherwise steer the whole campaign. Replicates of the
  same condition are averaged, not overwritten.

What it does **not** do: parse a free-text description into variables. The description
is a label carried onto the plan; the variables, ranges and goal are declared, because
guessing a chemist's ranges from prose is how you get a plate nobody can run.

## The interface

**Live: https://victornguyen7.github.io/LabLoop/**

Five screens, and only one of them is a demo.

| Screen | What it is |
| --- | --- |
| **New run** | The form. Title, description, variables with their ranges or choices, the goal and its direction, and optionally the results you already have, pasted as CSV. |
| **Bench** | One round at a time. The pending batch sits at the top with a field per well; file the results and the model refits and designs the next batch. Everything below is the whole run — plate map, response surface, best-so-far — filling in as you go. |
| **History** | Every run you have done. Open one and walk back through it round by round, with the predictions as they were made at the time. |
| **Benchmark** | The 20-seed sweep over published data. Static on purpose: a finished result, not live state. |
| **Overview** | Your runs, and a link to the evidence. |

`runs/` holds one JSON file per run and is not committed. A run stores its *inputs*
-- the definition, the batches proposed, the results typed back in -- and the model
is rebuilt from them on demand. There is no serialised estimator to go stale and no
derived number that can disagree with its own inputs.

Three things that are deliberate rather than unfinished:

- **A proposed batch is not history.** It is stored with `results: null` and spends
  no budget until the numbers come back. `Undo` withdraws the last entered round and
  everything proposed after it, because a batch designed on data you have just
  withdrawn cannot stand.
- **One model, not two.** The published site had the obvious option of a Gaussian
  process reimplemented in TypeScript. That is a second model to keep in step with
  the one the benchmark measured, and the surest way to publish numbers no sweep
  ever checked. Running the real package under Pyodide costs a slow first load and
  buys the guarantee that the site and the benchmark are the same code.
- **No CORS header on `labloop-server`.** It has no authentication, so granting any
  page on the internet the right to drive a local run is not a convenience worth
  having.
- **Predictions are frozen when made.** Re-deriving an old plan from a
  better-informed model would quietly rewrite the record the audit trail exists to
  keep.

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
| `intake.py` | **Your own run in, next plate out** -- pool, goal, result matching |
| `webdata.py` | The shapes the interface reads, shared by the server and the exporter |
| `server.py` | A stdlib JSON API over the loop, and the run store |
| `benchplan.py` | Plate maps with controls, CSV and printable export |
| `datasets/` | Dataset replay: the Dreher–Doyle and Pfizer HTE tables |
| `benchmark.py` | The policy sweep over many seeds, the curves, repeatability, the noise study |

The interface lives in `frontend/` (Next.js). See `frontend/README.md`.

## Getting started

```bash
uv sync
uv run labloop-fetch-data          # downloads the HTE source files
uv run pytest

uv run labloop-suggest --run run.json --results round1.csv   # your own run, CLI
uv run labloop-benchmark --seeds 20 --rounds 10  # the benchmark, to exports/
uv run labloop-benchmark --objective zprime --repeat 8   # assay quality + repeatability
uv run labloop-benchmark --noise-levels 0 2 5 10 20   # the failure mode
uv run python scripts/export_ui_data.py         # data for the interface

```

The interface needs no backend. It runs LabLoop's own Python -- `intake.py`,
`surrogate.py`, `server.py`, unchanged -- under Pyodide in a worker thread, so the
model fits in your browser and nothing you type is uploaded:

```bash
cd frontend && npm install && npm run dev      # the interface on :3000
```

The first load downloads a Python runtime with numpy, scipy, scikit-learn and
pandas, which is tens of megabytes; the browser caches it after that. Runs are kept
in `localStorage`.

`uv run labloop-server` still serves the same operations over HTTP for anyone who
wants to drive them from a script, and `runs/` is its on-disk store.

## Results

Every policy runs through the identical loop against the identical sealed oracle;
only how the batch is chosen differs. 20 seeds, 80 experiments, batch 8.

**Dreher-Doyle Buchwald-Hartwig**, 3,955 conditions:

| policy | best yield | reached within 5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| **labloop** | **99.3 +/- 1.4** | **20/20** | 28 |
| greedy | 97.9 +/- 3.4 | 16/20 | **26** |
| random | 92.9 +/- 5.4 | 9/20 | >80 |

A full factorial screen of this space is 3,955 reactions, so 28 experiments is a
99.3% reduction.

**Read those two columns together.** Greedy's median is two experiments faster, and
it fails outright on 4 seeds in 20 while labloop clears the bar on all 20. A median
is only over the seeds that arrived plus the censored ones; a policy that is quick
when it works and simply does not work a fifth of the time is not the faster policy.
Reliability is the column that matters at a bench, where you get one campaign, not
twenty.

On the Pfizer Suzuki-Miyaura screen (5,760 conditions) the median is 25 experiments,
20/20 seeds -- but there **greedy ties labloop** (99.10 vs 99.07, both 20/20) and only
random trails. That problem is easy enough that exploration buys nothing.

### Assay quality, not raw signal

Yield is the wrong objective for an assay: the loudest condition is not the most
usable one. `--objective zprime` optimises the Z-prime factor,
`1 - 3(sd_pos + sd_neg) / |mean_pos - mean_neg|`, computed from four replicate
positive and negative control wells per condition -- which is what makes the controls
on the bench plan load-bearing rather than decorative.

| policy | best Z-prime | reached within 5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| labloop | 0.873 +/- 0.029 | 18/20 | **17** |
| **greedy** | **0.876 +/- 0.025** | **19/20** | 20 |
| random | 0.850 +/- 0.056 | 16/20 | 22 |

**Greedy wins this one**, narrowly and on both columns that matter. Stated rather
than buried: on a surface where high signal and low variability are independent, the
posterior mean already carries most of the information, and the exploration bonus
mostly buys variance. The loop gets to a usable assay sooner (median 17 against 20)
and arrives slightly less often (18/20 against 19/20).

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
| 0 | 99.3 | 99.3 | 0.0 | 0/20 |
| 2 | 99.8 | 97.8 | 2.0 | **9/20** |
| 5 | 103.3 | 96.1 | 7.2 | 18/20 |
| 10 | 111.3 | 94.6 | 16.7 | 19/20 |
| 20 | 127.2 | 84.2 | 43.0 | 20/20 |

Keeping the best *measured* well selects for lucky error as well as genuine quality,
so at a plate noise of sd 2, 9 of 20 campaigns report a physically impossible yield
while the condition they found is genuinely good. The loop overstates itself more
than random does, because it deliberately samples where values are high (+43.0 points
at sd 20 against random's +33.5), and its real advantage decays from **+6.4 at sd 0 to
-2.3 at sd 20** -- it crosses over between sd 10 and sd 20 and ends up worse than
random sampling. That is the failure mode, and it is the honest one to lead with.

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
48 experiments to 37 -- a gain bought from row order, not from the model. The 28 above
is from the unbiased tie-break.

Two fixed, both found by feeding the model a small hand-entered run rather than a
dataset. The GP was free to explain any run as pure noise, and on 8 points it did:
`normalize_y` scales the variance to 1 and the `WhiteKernel` could reach 1.0, so the
marginal likelihood preferred a flat posterior by a hair (-11.35 against -11.38) and
the surrogate stopped fitting even its own training points -- it predicted 43.1 for a
measured 2.1 and for a measured 66.5, every candidate scored identically, and the
acquisition function ranked on nothing. Noise is now capped at half the variance, and
the Matern length scale is bounded below by the observed spacing rather than a fixed
1e-2 (it had been settling 70x below the closest pair of conditions, which asserts that
no condition informs any other; that happened in 7 of 45 rounds on real data). Together
these moved the headline from 19/20 seeds at a median of 34 to **20/20 at 28**.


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
