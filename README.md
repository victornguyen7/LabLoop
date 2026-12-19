# LabLoop

**Proposes which experiments to run next, so a lab finds good conditions in tens of
experiments instead of thousands.**

You define the variables and their ranges. LabLoop suggests a batch of conditions,
you run them and enter the results, and the model refits and proposes the next
batch. Each round narrows the search.

It is not tied to a field. `scripts/seed_demo_runs.py` drives the same loop over
3D-print warp, a robot's grasp rate, a perovskite anneal, a qPCR assay and a CHO
cell culture without changing a line of the model — it sees variables, a pool and
a number to move, never a discipline. Minimising works too (warp, cost, cycle
time). The benchmark below is chemistry because that is where published
full-factorial screens are.

### [→ Try it](https://victornguyen7.github.io/LabLoop/)

Nothing to install. The model runs in your browser, so nothing you type is
uploaded.

## Does it work?

Replaying the Dreher–Doyle Buchwald–Hartwig screen (3,955 published reactions,
outcomes sealed behind an oracle), 20 seeds, batch 8:

| policy | best yield | reached within 5% of optimum | median experiments to target |
| --- | --- | --- | --- |
| **labloop** | **99.3 ± 1.4** | **20/20** | 28 |
| greedy | 97.9 ± 3.4 | 16/20 | **26** |
| random | 92.9 ± 5.4 | 9/20 | >80 |

28 experiments against a 3,955-reaction full factorial. Greedy's median is two
faster and it fails outright on 4 seeds in 20 — at a bench you get one campaign,
not twenty.

It also has a measured failure mode: past a plate noise of about sd 15 it is worse
than random. That, and the rest, is in [docs/results.md](docs/results.md).

## Run it locally

```bash
uv sync && uv run pytest
cd frontend && npm install && npm run dev      # :3000
```

## Docs

| | |
| --- | --- |
| [demo-script.md](docs/demo-script.md) | The 3-minute demo video, shot by shot |
| [usage.md](docs/usage.md) | Website, local, CLI, benchmark |
| [architecture.md](docs/architecture.md) | The sealed-oracle boundary, modules, the browser port |
| [stack.md](docs/stack.md) | Dependencies, and what was deliberately not used |
| [results.md](docs/results.md) | Measured evidence and known limitations |
| [prior-art.md](docs/prior-art.md) | What exists already; what this does not claim |
| [pitch.md](docs/pitch.md) | Problem, market, positioning |
| [spec.md](docs/spec.md) | The original build spec |

Christmas Final Hack 2026 · Track T02 AI for Science.

## Licence and attribution

The datasets are the work of their original authors (Ahneman et al., *Science*
2018; Perera et al., *Science* 2018) and are redistributed here only as a download
script.
