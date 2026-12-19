"""Choosing the batch: expected improvement with a diversity filter.

Batching is not cosmetic -- a real lab runs a whole plate column at once, not one
well at a time. The diversity filter stops the eight picks collapsing onto nearly
identical conditions.
"""

from __future__ import annotations

import numpy as np
from scipy.stats import norm


def expected_improvement(mu: np.ndarray, sd: np.ndarray, best: float, xi: float = 0.0) -> np.ndarray:
    """EI for maximisation. ``xi`` adds a constant exploration margin."""
    sd = np.maximum(sd, 1e-9)
    z = (mu - best - xi) / sd
    return (mu - best - xi) * norm.cdf(z) + sd * norm.pdf(z)


def diverse_topk(
    score: np.ndarray,
    X_pool: np.ndarray,
    batch_size: int,
    min_sep: float = 0.12,
    span: np.ndarray | None = None,
) -> np.ndarray:
    """Take the highest scoring candidates, skipping any too close to a pick.

    If the separation constraint cannot fill the batch, it is relaxed rather than
    returning a short plate.
    """
    span = np.ones(X_pool.shape[1]) if span is None else np.asarray(span, dtype=float)
    span = np.where(span > 0, span, 1.0)
    order = np.argsort(-score)

    picks: list[int] = []
    for i in order:
        if all(np.linalg.norm((X_pool[i] - X_pool[j]) / span) > min_sep for j in picks):
            picks.append(int(i))
        if len(picks) == batch_size:
            return np.array(picks, dtype=int)

    for i in order:  # relax: fill the rest of the plate by score alone
        if int(i) not in picks:
            picks.append(int(i))
        if len(picks) == batch_size:
            break
    return np.array(picks, dtype=int)


def seed_design(
    X_pool: np.ndarray, batch_size: int, seed: int | None = None, candidates: int = 2000
) -> np.ndarray:
    """A space-filling design for the first rounds.

    Before the model has 2 x n_features points there is nothing worth fitting, and
    without this the first batch is nonsense. Greedy max-min distance (farthest
    point sampling) from a random start.
    """
    rng = np.random.default_rng(seed)
    n = len(X_pool)
    batch_size = min(batch_size, n)
    sub = rng.choice(n, size=min(candidates, n), replace=False)
    picks = [int(sub[rng.integers(len(sub))])]
    dist = np.linalg.norm(X_pool[sub] - X_pool[picks[0]], axis=1)
    while len(picks) < batch_size:
        nxt = int(sub[int(dist.argmax())])
        picks.append(nxt)
        dist = np.minimum(dist, np.linalg.norm(X_pool[sub] - X_pool[nxt], axis=1))
    return np.array(picks, dtype=int)
