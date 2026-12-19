# Using LabLoop

Three ways in: the website, a local interface, or the CLI. All three run the same
model.

LabLoop asks for variables, their ranges or choices, and one number you want to
move. It has no idea what field you are in. The worked examples below are a
coupling reaction, but `scripts/seed_demo_runs.py` builds the same loop over five
others without changing a line of the model:

| Run | Field | Goal |
| --- | --- | --- |
| FDM 3D print — part warp | manufacturing | **minimise** mm |
| Robot pick-and-place — grasp success | robotics | maximise % |
| Perovskite film — power conversion efficiency | materials | maximise % |
| qPCR assay — amplification efficiency | molecular biology | maximise % |
| CHO fed-batch — mAb titre | bioprocess | maximise mg/L |

Their measurements come from hidden response surfaces standing in for instruments,
so they show the software is domain-agnostic — not that it has been validated in
those fields. The [benchmark](results.md) is the measured evidence, and it is
chemistry.

## The website

**https://victornguyen7.github.io/LabLoop/** — nothing to install. The model runs
in your tab, so nothing you type is uploaded and your runs stay in that browser.

The first visit downloads a Python runtime (tens of megabytes) before anything can
be fitted; the browser caches it afterwards.

| Screen | What it is |
| --- | --- |
| **New run** | The form. Title, description, variables with their ranges or choices, the goal and its direction, and optionally results you already have, pasted as CSV. |
| **Bench** | One round at a time. The pending batch sits at the top with a field per well; file the results and the model refits and designs the next batch. Everything below is the whole run — plate map, response surface, best-so-far — filling in as you go. |
| **History** | Every run you have done. Open one and walk back through it round by round, with the predictions as they were made at the time. |
| **Benchmark** | The 20-seed sweep over published data. Static on purpose: a finished result, not live state. |
| **Overview** | Your runs, and a link to the evidence. |

## Local

```bash
uv sync
uv run pytest

cd frontend && npm install && npm run dev      # :3000
```

`npm run dev` zips `src/labloop/` into `frontend/public/py/` first, so the
interface always runs the Python in your working tree.

`uv run labloop-server` additionally serves the same operations over HTTP
(`/api/runs`, `/api/runs/{id}/results`, `/api/runs/{id}/undo`) for driving a run
from a script. Its store is `runs/`, one JSON file per run.

## The CLI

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

Out comes the report and a plate of conditions that have *not* been run:

```
Goal: maximise yield %, target 85 %
Entered: 8 experiments
Best so far: 66.5 % at temperature=80.0, equiv_base=3.0, catalyst=T3P, solvent=THF
Still 18.5 % short of the target.

ROUND 2 — Plate 1, Column 2            Generated 13:48, Dec 19
Well  temperature  equiv_base  catalyst  solvent        Predicted
A2    70.0         3.0         T3P       THF      52.99 +/- 17.52
B2    80.0         2.5         T3P       THF      51.33 +/- 18.10
...
Controls: G12 = negative control (blank)   H12 = positive control (reference)
```

## What the intake guarantees

- **Nothing is invented.** The oracle is `ManualOracle`: you are the ground truth,
  and the model only ever learns a number you typed back in.
- **The plan is not history.** A proposal is never filed as though it had been run.
  Results arrive, then the round exists.
- **`minimise` works** (impurity, cost, time). The loop maximises internally, so the
  sign flips on the way in and back on the way out; every number shown to a human is
  in your own units.
- **Your data is not quietly edited.** An off-grid value is snapped to the nearest
  grid point. A value *outside* the declared range is refused rather than clamped.
  Replicates of the same condition are averaged, not overwritten.

## The benchmark

```bash
uv run labloop-fetch-data                                 # the HTE source files
uv run labloop-benchmark --seeds 20 --rounds 10           # headline, to exports/
uv run labloop-benchmark --objective zprime --repeat 8    # assay quality + repeatability
uv run labloop-benchmark --noise-levels 0 2 5 10 20       # the failure mode
uv run python scripts/export_ui_data.py                   # data for the interface
```

Results in [results.md](results.md).
