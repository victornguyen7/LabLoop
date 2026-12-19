"""The loop: suggest, observe, refit, suggest again.

A campaign holds the observed set and the round history. It never sees an outcome
except through ``Oracle.run``.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from .oracle import Oracle
from .policies import Suggestion, suggest
from .space import ConditionSpace


@dataclass
class Round:
    number: int
    idx: np.ndarray
    predicted_mu: np.ndarray
    predicted_sd: np.ndarray
    measured: np.ndarray | None = None
    reason: str = ""
    timestamp: pd.Timestamp = field(default_factory=pd.Timestamp.now)


class Campaign:
    """One optimisation campaign over one condition space."""

    def __init__(
        self,
        space: ConditionSpace,
        oracle: Oracle,
        objective: str = "yield",
        batch_size: int = 8,
        policy: str = "labloop",
        min_sep: float = 0.12,
        n_seed: int | None = None,
        seed: int | None = None,
    ):
        # Two points per variable before fitting anything -- enough to place the
        # first length scale, few enough to leave most of the budget to the model.
        self.n_seed = 2 * len(space.variables) if n_seed is None else n_seed
        self.space = space
        self.oracle = oracle
        self.objective = objective
        self.batch_size = batch_size
        self.policy = policy
        self.min_sep = min_sep
        self.seed = seed
        self.observed: list[int] = []
        self.y_obs: list[float] = []
        self.rounds: list[Round] = []
        self._pending: Suggestion | None = None

    # -- the loop -----------------------------------------------------------
    def propose(self, batch_size: int | None = None) -> Suggestion:
        """Design the next batch. Does not consume experiment budget."""
        s = suggest(
            self.space.X,
            self.observed,
            np.asarray(self.y_obs, dtype=float),
            batch_size=batch_size or self.batch_size,
            policy=self.policy,
            min_sep=self.min_sep,
            n_seed=self.n_seed,
            seed=None if self.seed is None else self.seed + len(self.rounds),
        )
        self._pending = s
        return s

    def observe(self, s: Suggestion | None = None, results: np.ndarray | None = None) -> Round:
        """Run the batch through the oracle (or file results handed in by hand)."""
        s = s or self._pending
        if s is None:
            raise RuntimeError("nothing proposed yet -- call propose() first")
        y = np.asarray(results, dtype=float) if results is not None else self.oracle.run(s.idx)
        if len(y) != len(s.idx):
            raise ValueError(f"got {len(y)} results for {len(s.idx)} conditions")

        mu, sd = s.predicted()
        rnd = Round(len(self.rounds) + 1, np.asarray(s.idx), mu, sd, y, s.reason)
        self.rounds.append(rnd)
        self.observed.extend(int(i) for i in s.idx)
        self.y_obs.extend(float(v) for v in y)
        self._pending = None
        return rnd

    def pending_round(self) -> Round:
        """The proposed batch as a round with no results yet -- what goes to the bench.

        Deliberately not appended to the history. Nothing happened until results
        come back, and a plan sitting in the history as though it had been run is
        the one thing an audit trail must never show.
        """
        if self._pending is None:
            raise RuntimeError("nothing proposed yet -- call propose() first")
        mu, sd = self._pending.predicted()
        return Round(
            len(self.rounds) + 1,
            np.asarray(self._pending.idx),
            mu,
            sd,
            None,
            self._pending.reason,
        )

    def step(self, batch_size: int | None = None) -> Round:
        """One full round, for automated oracles."""
        return self.observe(self.propose(batch_size))

    def run(self, n_rounds: int, batch_size: int | None = None) -> list[Round]:
        return [self.step(batch_size) for _ in range(n_rounds)]

    # -- what we know -------------------------------------------------------
    @property
    def best_value(self) -> float:
        return float(np.max(self.y_obs)) if self.y_obs else float("nan")

    @property
    def best_index(self) -> int | None:
        return None if not self.y_obs else self.observed[int(np.argmax(self.y_obs))]

    @property
    def best_condition(self) -> dict | None:
        i = self.best_index
        return None if i is None else self.space.describe(i)

    def best_so_far(self) -> np.ndarray:
        """Best outcome against experiments used -- the benchmark curve."""
        return np.maximum.accumulate(np.asarray(self.y_obs, dtype=float))

    def history(self) -> pd.DataFrame:
        """Every experiment with its round, prediction and measured result.
        Timestamped and exportable -- this is the answer to "is this auditable?"."""
        rows = []
        for r in self.rounds:
            for k, i in enumerate(r.idx):
                rows.append(
                    {
                        "round": r.number,
                        "timestamp": r.timestamp,
                        "condition_index": int(i),
                        **self.space.describe(int(i)),
                        "predicted": r.predicted_mu[k],
                        "predicted_sd": r.predicted_sd[k],
                        self.objective: None if r.measured is None else r.measured[k],
                        "policy": self.policy,
                        "selection": r.reason,
                    }
                )
        return pd.DataFrame(rows)
