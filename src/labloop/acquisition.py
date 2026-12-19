"""Choosing the batch: expected improvement with a diversity filter.

Batching is not cosmetic -- a real lab runs a whole plate column at once, not one
well at a time. The diversity filter stops the eight picks collapsing onto nearly
identical conditions.
"""

from __future__ import annotations

import numpy as np
from scipy.stats import norm


def rank(
    score: np.ndarray, rng: np.random.Generator | None = None, places: int = 9
) -> np.ndarray:
    """Candidate indices best first, ties broken by a seeded coin toss.

    Every policy ranks through here, because ranking a one-hot condition space is
    tie-dominated: among the top 200 predicted means on Buchwald-Hartwig only ~77
    values are distinct, since conditions the kernel cannot tell apart get the same
    posterior. Left to an unstable sort, a difference in the last bits reorders the
    plate and the benchmark stops being reproducible.

    Quantising makes near-ties exact ties, and the tie-break must then be random,
    not positional. Falling back to the index looks tidier and is a silent cheat:
    the condition table is sorted by aryl halide and then ligand, so preferring the
    lower index systematically walks one corner of the space first. On this dataset
    that alone moved the headline from a median of 48 experiments to 37 -- a gain
    bought from row order rather than from the model.

    Quantising is relative to the largest score, not absolute. Expected improvement
    is O(1) here only because the posterior uncertainty saturates in one-hot space;
    on a problem where EI collapses toward zero, rounding to a fixed nine decimals
    would flatten every candidate to 0.0 and turn the headline policy into random
    sampling without anything failing.
    """
    s = np.asarray(score, dtype=float)
    scale = np.max(np.abs(s)) if s.size else 0.0
    s = -np.round(s / scale, places) if scale > 0 else np.zeros_like(s)
    if rng is None:
        return np.argsort(s, kind="stable")
    return np.lexsort((rng.permutation(len(s)), s))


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
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Take the highest scoring candidates, skipping any too close to a pick.

    If the separation constraint cannot fill the batch, it is relaxed rather than
    returning a short plate.
    """
    order = rank(score, rng)

    picks: list[int] = []
    for i in order:
        if all(np.linalg.norm(X_pool[i] - X_pool[j]) > min_sep for j in picks):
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
