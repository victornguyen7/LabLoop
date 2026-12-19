"""Dataset replay against the Dreher-Doyle screen: does the loop close on real data?

Run:  uv run python scripts/smoke_replay.py
"""

from __future__ import annotations

import warnings

import numpy as np
from sklearn.exceptions import ConvergenceWarning

from labloop import Campaign, bench_plan, printable
from labloop.datasets import campaign_inputs

warnings.filterwarnings("ignore", category=ConvergenceWarning)

BATCH = 8
ROUNDS = 6


def campaign_for(policy: str, seed: int) -> Campaign:
    space, oracle = campaign_inputs("buchwald_hartwig", seed=seed)
    c = Campaign(space, oracle, objective="yield", batch_size=BATCH, policy=policy, seed=seed)
    c.run(ROUNDS)
    return c


def main() -> None:
    space, oracle = campaign_inputs("buchwald_hartwig", seed=0)
    print(f"{space}")
    print(f"pool: {len(space)} conditions, hidden optimum {oracle.true_optimum:.1f}% yield\n")

    runs = {p: [campaign_for(p, s) for s in range(5)] for p in ("labloop", "random", "greedy")}
    for policy, cs in runs.items():
        best = np.array([c.best_value for c in cs])
        print(
            f"{policy:10s} after {BATCH * ROUNDS:3d} experiments: "
            f"best yield {best.mean():5.1f} +/- {best.std():4.1f} %"
        )

    c = runs["labloop"][0]
    print(f"\nbudget spent: {c.oracle.calls} of {len(space)} conditions "
          f"({100 * c.oracle.calls / len(space):.1f}% of a full factorial screen)")
    print(f"best condition found: {c.best_condition}")
    print(f"best yield: {c.best_value:.1f}%  (dataset optimum {c.oracle.true_optimum:.1f}%)\n")
    print(printable(bench_plan(c, column=3), objective="yield"))


if __name__ == "__main__":
    main()
