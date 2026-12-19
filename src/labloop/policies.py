"""How a batch is chosen. Every baseline runs through the identical loop; only
this function differs. That is what makes the benchmark a fair comparison.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .acquisition import diverse_topk, expected_improvement, seed_design
from .surrogate import fit_gp, predict


@dataclass
class Suggestion:
    """A batch of conditions plus what the model believed when it chose them."""

    idx: np.ndarray
    mu: np.ndarray | None = None  # posterior mean over the whole pool
    sd: np.ndarray | None = None
    reason: str = ""

    def predicted(self) -> tuple[np.ndarray, np.ndarray]:
        """Mean and sd for the picked conditions only, for the bench plan."""
        if self.mu is None or self.sd is None:
            return np.full(len(self.idx), np.nan), np.full(len(self.idx), np.nan)
        return self.mu[self.idx], self.sd[self.idx]


def _unseen(pool_size: int, observed: list[int]) -> np.ndarray:
    mask = np.ones(pool_size, dtype=bool)
    if observed:
        mask[np.asarray(observed, dtype=int)] = False
    return np.flatnonzero(mask)


def suggest(
    X_pool: np.ndarray,
    observed: list[int],
    y_obs: np.ndarray,
    batch_size: int = 8,
    policy: str = "labloop",
    min_sep: float = 0.12,
    span: np.ndarray | None = None,
    n_seed: int | None = None,
    seed: int | None = None,
) -> Suggestion:
    """Propose the next batch from the unseen pool.

    policy:
      labloop -- expected improvement + diversity filter
      random    -- uniform choice from the unseen pool
      greedy    -- highest predicted mean, no uncertainty (shows why exploration matters)

    ``n_seed`` is how many points to collect before fitting anything. Count
    *variables*, not one-hot features: four categorical variables can expand to
    forty-odd columns, and gating on those would keep the model in seed design for
    the whole campaign.
    """
    free = _unseen(len(X_pool), observed)
    if len(free) == 0:
        raise RuntimeError("the condition pool is exhausted")
    batch_size = min(batch_size, len(free))
    rng = np.random.default_rng(seed)

    if policy == "random":
        return Suggestion(rng.choice(free, size=batch_size, replace=False), reason="random")

    # Seed design: nothing worth fitting yet.
    if n_seed is None:
        n_seed = 2 * X_pool.shape[1]
    if len(observed) < n_seed:
        local = seed_design(X_pool[free], batch_size, seed=seed)
        return Suggestion(free[local], reason="space-filling seed design")

    gp = fit_gp(X_pool[np.asarray(observed, dtype=int)], y_obs, seed=seed)
    mu, sd = predict(gp, X_pool)

    if policy == "greedy":
        score = mu[free]
        picks = free[np.argsort(-score)[:batch_size]]
        return Suggestion(picks, mu, sd, reason="greedy: highest predicted mean")

    if policy != "labloop":
        raise ValueError(f"unknown policy: {policy!r}")

    ei = expected_improvement(mu[free], sd[free], best=float(np.max(y_obs)))
    local = diverse_topk(ei, X_pool[free], batch_size, min_sep=min_sep, span=span)
    return Suggestion(free[local], mu, sd, reason="expected improvement + diversity filter")
