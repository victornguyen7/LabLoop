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

from labloop.benchmark import noise_study, sweep

warnings.filterwarnings("ignore", category=ConvergenceWarning)

DATASET = "buchwald_hartwig"
BATCH = 8
ROUNDS = 10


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
        ("benchmark", export_benchmark()),
        ("noise", export_noise()),
    ):
        dest = out / f"{name}.json"
        dest.write_text(json.dumps(_round_floats(payload), indent=1))
        print(f"wrote {dest}  ({dest.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
