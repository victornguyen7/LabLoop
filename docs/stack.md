# Stack

Every choice here is boring on purpose. A hackathon build that fails on stage
usually fails on something it did not need.

## Model

| | | Why |
| --- | --- | --- |
| Python | ≥ 3.11 | |
| numpy | ≥ 2.0 | |
| scipy | ≥ 1.14 | The normal CDF/PDF in expected improvement |
| scikit-learn | ≥ 1.5 | `GaussianProcessRegressor`, Matern ν=2.5 × Constant + White |
| pandas | ≥ 2.2 | Reading HTE tables and pasted CSV |
| openpyxl | ≥ 3.1 | One published dataset ships as `.xlsx` |
| matplotlib | ≥ 3.9 | Benchmark figures only, imported lazily inside the functions that draw |

**No BO framework.** BoTorch, GPyTorch and Ax all do this well and all bring a
torch install. GP + expected improvement + a diversity filter is about 160 lines
across `surrogate.py`, `acquisition.py` and `policies.py`, and those lines are the
part a judge will ask about.

**scikit-learn over a hand-rolled GP** because the kernel hyperparameters are fitted
by marginal likelihood, and getting that wrong silently is exactly the failure this
project had (see [results.md](results.md#known-limitations)).

## Interface

| | | Why |
| --- | --- | --- |
| Next.js | 16.5.3 | Static export (`output: "export"`) — the site is plain files |
| React | 19.3.1 | |
| Tailwind CSS | 4.3.3 | Loaded through Turbopack, no PostCSS config |
| TypeScript | 5.x | |

No component library, no chart library, no state manager. The plate map, heatmap
and curve are hand-written SVG, because a plate map is a grid of circles and a
charting dependency would be larger than the thing it draws.

## Running the model in the browser

| | | Why |
| --- | --- | --- |
| Pyodide | 0.28.3 (CDN) | Runs the real `labloop` package in a worker, so there is only one model |

numpy, scipy, scikit-learn and pandas all ship as Pyodide wheels, which is what
makes this possible at all. See [architecture.md](architecture.md#running-the-model-in-the-browser).

## Serving and tooling

| | | Why |
| --- | --- | --- |
| `http.server` (stdlib) | | The local API is ~290 lines; FastAPI would add a dependency and a server to the one thing that has to work offline |
| uv | | Dependency resolution and the `labloop-*` entry points |
| pytest | | 95 tests |
| GitHub Actions → Pages | | `.github/workflows/pages.yml`, redeploys on push to `main` |

## Data

Published high-throughput screening tables, fetched by `labloop-fetch-data` and
never committed. See [results.md](results.md#data).
