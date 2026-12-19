# Architecture

## The boundary

The system has one hard rule: an oracle stands in for the lab, and the model may
only learn what the oracle hands back.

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

`oracle.calls` is the experiment budget counter and the number in the headline
result. If the model were fitted on the whole dataset it would already know the
optimum and the benchmark would prove nothing, so the boundary is enforced in code
rather than by convention.

**The no-leakage rule.** The feature matrix is built over the full condition space
up front — knowing which conditions *exist* is fair, since a chemist knows their
reagent shelf. Knowing their *outcomes* is not. Only `Oracle.run()` touches the
outcome column.

## Modules

| Module | What it holds |
| --- | --- |
| `space.py` | `Variable`, `ConditionSpace` — the candidate pool and its feature matrix |
| `oracle.py` | `DatasetOracle`, `ManualOracle`, `SimulatorOracle`, `AssayOracle` behind one interface |
| `objectives.py` | Z-prime and signal-to-background: what the loop is told to maximise |
| `surrogate.py` | The GP, refit each round |
| `acquisition.py` | Ranking, expected improvement, diversity filter, space-filling seed design |
| `policies.py` | `labloop`, `random`, `greedy` — the only thing the baselines change |
| `campaign.py` | The suggest → observe → refit loop, with an auditable history |
| `intake.py` | **Your own run in, next plate out** — pool, goal, result matching |
| `webdata.py` | The shapes the interface reads, shared by the server and the exporter |
| `server.py` | A stdlib JSON API over the loop, and the run store |
| `benchplan.py` | Plate maps with controls, CSV and printable export |
| `datasets/` | Dataset replay: the Dreher–Doyle and Pfizer HTE tables |
| `benchmark.py` | The policy sweep over many seeds, the curves, repeatability, the noise study |

The interface lives in `frontend/` (Next.js). See [stack.md](stack.md).

## How a run is stored

A run stores its **inputs** — the definition, the batches proposed, the results
typed back in — and the model is rebuilt from them on demand. There is no
serialised estimator to go stale and no derived number that can disagree with its
own inputs.

Locally that is one JSON file per run in `runs/` (gitignored). In the browser it is
one entry per run in `localStorage`. The shape is identical.

## Running the model in the browser

The published site is static: GitHub Pages cannot run Python. The obvious option
was a Gaussian process reimplemented in TypeScript, which means a second model to
keep in step with the one the benchmark measured — and the surest way to publish
numbers no sweep ever checked.

Instead the project's own package runs under [Pyodide](https://pyodide.org) in a
worker thread. `server.py` reaches the filesystem through exactly three functions:

```python
server.read_state  = _read   # localStorage instead of a file
server.write_state = _write
server.all_states  = _all
```

Replacing those is the whole port. Every rule about round order, undo and what
counts as entered stays where it already lives, so the site and the benchmark run
the same code.

- Worker: `frontend/public/py/labloop-worker.mjs`
- Client: `frontend/lib/api.ts` (same surface as the HTTP API)
- `npm run build` zips `src/labloop/` into `public/py/labloop.zip`, so the site
  cannot ship stale Python.

**The cost, stated:** the first visit downloads a Python runtime plus numpy, scipy,
scikit-learn and pandas — tens of megabytes. The browser caches it afterwards.
`localStorage` caps at about 5 MB, and a run holds a prediction for every condition
in the pool (~25 KB per round on a 1,500-condition space), so the interface says so
rather than dropping a round silently.

## Deliberate decisions

These look like gaps until you know why they are there.

- **A proposed batch is not history.** It is stored with `results: null` and spends
  no budget until the numbers come back. `Undo` withdraws the last entered round
  *and everything proposed after it*, because a batch designed on data you have
  just withdrawn cannot stand.
- **Predictions are frozen when made.** Re-deriving an old plan from a
  better-informed model would quietly rewrite the record the audit trail exists to
  keep.
- **Ties are broken by a seeded coin toss.** In a one-hot space ranking is
  tie-dominated. Breaking ties by index looks tidier and is a silent cheat — see
  [results.md](results.md#known-limitations).
- **Off-grid values are snapped; out-of-range values are refused.** Refusing a
  47 °C row when the grid holds 50 throws away a real experiment. Clamping an
  800 °C row hides a typo that would steer the whole campaign.
- **No CORS header on `labloop-server`.** It has no authentication, so granting any
  page on the internet the right to drive a local run is not a convenience worth
  having. The dev frontend reaches it same-origin through a proxy.
- **Controls live in plate column 12**, not in the last two wells of the sample
  column. Otherwise a batch of 8 spills into the next column and two rounds claim
  the same well.
