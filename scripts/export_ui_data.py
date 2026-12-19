"""Export real campaign and benchmark data for the frontend.

The interface shows numbers that came out of the actual loop, not fixtures. This
script runs one campaign round by round -- capturing the GP posterior at the moment
each batch was chosen, which is what the heatmap replays -- then runs the policy
sweep, and writes both to frontend/public/data/.

Run:  uv run python scripts/export_ui_data.py
"""

from __future__ import annotations

import json
import warnings
from pathlib import Path

import numpy as np
from sklearn.exceptions import ConvergenceWarning

from labloop import Campaign
from labloop.benchmark import noise_study, sweep
from labloop.benchplan import ROWS, well_names
from labloop.datasets import campaign_inputs

warnings.filterwarnings("ignore", category=ConvergenceWarning)

DATASET = "buchwald_hartwig"
BATCH = 8
ROUNDS = 10
SEED = 0
ROW_VAR, COL_VAR = "ligand", "additive"


def out_dir() -> Path:
    return Path(__file__).resolve().parents[1] / "frontend" / "public" / "data"


def _round_floats(obj, places: int = 3):
    """Trim float precision -- 14 significant digits of GP posterior is payload,
    not information, and it triples the JSON the browser has to parse."""
    if isinstance(obj, float):
        return None if not np.isfinite(obj) else round(obj, places)
    if isinstance(obj, dict):
        return {k: _round_floats(v, places) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_round_floats(v, places) for v in obj]
    return obj


def export_campaign() -> dict:
    space, oracle = campaign_inputs(DATASET, seed=SEED)
    c = Campaign(space, oracle, objective="yield", batch_size=BATCH, policy="labloop", seed=SEED)

    rounds = []
    surfaces = []
    for _ in range(ROUNDS):
        s = c.propose()
        mu, sd = s.mu, s.sd
        r = c.observe(s)

        # One plate column per round, the way a campaign actually fills a plate:
        # a batch of 8 is exactly rows A-H. Controls are plate-level (column 12),
        # not per-column, so they do not collide with a full column of picks.
        wells = well_names(len(r.idx), column=r.number, rows=ROWS)
        picks = [
            {
                "index": int(i),
                "well": wells[k],
                "condition": {kk: str(vv) for kk, vv in space.describe(int(i)).items()},
                "predicted": float(r.predicted_mu[k]),
                "predictedSd": float(r.predicted_sd[k]),
                "measured": float(r.measured[k]),
            }
            for k, i in enumerate(r.idx)
        ]
        rounds.append(
            {
                "number": r.number,
                "reason": r.reason,
                "timestamp": r.timestamp.isoformat(timespec="seconds"),
                "experimentsUsed": int(c.oracle.calls),
                "bestSoFar": float(np.max(c.y_obs)),
                "picks": picks,
            }
        )
        surfaces.append((mu, sd))

    # The slice the scientist ends up caring about: hold the best-found aryl halide
    # and base fixed, vary ligand against additive. Chosen from observed data, never
    # from the sealed outcome column.
    best = space.describe(c.best_index)
    fixed = {k: str(v) for k, v in best.items() if k not in (ROW_VAR, COL_VAR)}

    table = space.table
    mask = np.ones(len(table), dtype=bool)
    for col, val in fixed.items():
        mask &= table[col].astype(str).to_numpy() == val
    sl = np.flatnonzero(mask)

    row_levels = sorted(table[ROW_VAR].astype(str).unique().tolist())
    col_levels = sorted(table[COL_VAR].astype(str).unique().tolist())
    pos = {(str(table.at[i, ROW_VAR]), str(table.at[i, COL_VAR])): int(i) for i in sl}

    grid_index = [[pos.get((r, cc), -1) for cc in col_levels] for r in row_levels]

    for rnd, (mu, sd) in zip(rounds, surfaces):
        if mu is None:
            rnd["surface"] = None  # seed design: there is no model yet, so show none
            continue
        rnd["surface"] = {
            "mu": [[float(mu[i]) if i >= 0 else None for i in row] for row in grid_index],
            "sd": [[float(sd[i]) if i >= 0 else None for i in row] for row in grid_index],
        }

    truth = [
        [float(oracle._y[i]) if i >= 0 else None for i in row]  # noqa: SLF001
        for row in grid_index
    ]

    return {
        "dataset": DATASET,
        "title": "Dreher-Doyle Buchwald-Hartwig C-N coupling",
        "objective": "yield",
        "unit": "%",
        "optimum": float(oracle.true_optimum),
        "poolSize": int(len(space)),
        "batchSize": BATCH,
        "policy": "labloop",
        "variables": [
            {
                "name": v.name,
                "kind": v.kind,
                "levels": [str(x) for x in v.levels],
                "unit": v.unit,
            }
            for v in space.variables
        ],
        "slice": {
            "rowVar": ROW_VAR,
            "colVar": COL_VAR,
            "fixed": fixed,
            "rows": row_levels,
            "cols": col_levels,
            "index": grid_index,
            # Revealed only on the replay's final frame, so a viewer can see what
            # the loop was searching for. Never read by the model.
            "truth": truth,
        },
        "rounds": rounds,
        "best": {
            "condition": {k: str(v) for k, v in best.items()},
            "value": float(c.best_value),
            "experiments": int(c.oracle.calls),
        },
    }


def export_benchmark() -> dict:
    sw = sweep(dataset=DATASET, n_seeds=20, batch_size=BATCH, n_rounds=ROUNDS, verbose=False)
    series = []
    for policy, arr in sw.curves.items():
        mean, sd = arr.mean(axis=0), arr.std(axis=0)
        n = sw.experiments_to_target(policy)
        reached = np.isfinite(n)
        med = sw.median_to_target(policy)
        series.append(
            {
                "policy": policy,
                "mean": [float(v) for v in mean],
                "sd": [float(v) for v in sd],
                "final": float(mean[-1]),
                "finalSd": float(sd[-1]),
                "reached": int(reached.sum()),
                "seeds": int(len(n)),
                "medianToTarget": None if np.isinf(med) else float(med),
            }
        )
    return {
        "dataset": DATASET,
        "objective": "yield",
        "optimum": float(sw.optimum),
        "poolSize": int(sw.pool_size),
        "nExperiments": int(sw.n_experiments),
        "batchSize": int(sw.batch_size),
        "seeds": len(sw.seeds),
        "target": float(sw.target(0.05)),
        "headline": sw.headline(),
        "series": series,
    }


NOISE_LEVELS = (0.0, 2.0, 5.0, 10.0, 20.0)
NOISE_POLICIES = ("labloop", "random")


def export_noise() -> dict:
    """The reported-vs-actual gap, for the interface's honesty panel.

    ``reported`` is the best value the campaign measured -- what a scientist
    reading the screen believes. ``actual`` is the noiseless value of that same
    condition -- what they get on re-running it. The gap is the optimizer's curse,
    and a reported yield above 100% is its visible symptom.
    """
    study = noise_study(
        dataset=DATASET,
        noise_levels=NOISE_LEVELS,
        policies=NOISE_POLICIES,
        n_seeds=20,
        batch_size=BATCH,
        n_rounds=ROUNDS,
        verbose=False,
    )

    levels = []
    for noise, g in study.groupby("noise_sd", sort=True):
        by_policy = {
            row["policy"]: {
                "reported": float(row["reported_mean"]),
                "actual": float(row["actual_mean"]),
                "actualSd": float(row["actual_sd"]),
                "overstatement": float(row["overstatement"]),
                "impossible": int(row["impossible_claims"]),
            }
            for _, row in g.iterrows()
        }
        advantage = None
        if "labloop" in by_policy and "random" in by_policy:
            advantage = by_policy["labloop"]["actual"] - by_policy["random"]["actual"]
        levels.append(
            {"noiseSd": float(noise), "policies": by_policy, "advantage": advantage}
        )

    return {
        "dataset": DATASET,
        "objective": "yield",
        "unit": "%",
        # The readout cannot physically exceed this. Any reported value above it
        # is lucky measurement error, not a discovery.
        "maxPossible": 100.0,
        "seeds": 20,
        "nExperiments": BATCH * ROUNDS,
        "policies": list(NOISE_POLICIES),
        "levels": levels,
    }


def main() -> None:
    out = out_dir()
    out.mkdir(parents=True, exist_ok=True)

    for name, payload in (
        ("campaign", export_campaign()),
        ("benchmark", export_benchmark()),
        ("noise", export_noise()),
    ):
        dest = out / f"{name}.json"
        dest.write_text(json.dumps(_round_floats(payload), indent=1))
        print(f"wrote {dest}  ({dest.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
