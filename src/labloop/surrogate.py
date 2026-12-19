"""The GP surrogate, refit from scratch each round on the observed set only.

Why a GP and not a network: data is the expensive thing. With 5 to 40 points a GP
gives calibrated uncertainty, which is exactly what the acquisition function
consumes; a network would overfit and return no error bars.
"""

from __future__ import annotations

import numpy as np
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import ConstantKernel, Matern, WhiteKernel


def fit_gp(
    X_obs: np.ndarray, y_obs: np.ndarray, seed: int | None = None
) -> GaussianProcessRegressor:
    """Refit a GP on the experiments run so far. No warm start, by design."""
    X = np.asarray(X_obs, dtype=float)
    y = np.asarray(y_obs, dtype=float)

    # The length scale is bounded by how far apart the observed conditions actually
    # are, not by a fixed 1e-2. Left at a constant the marginal likelihood is free to
    # pick a length scale far below the closest pair of conditions -- 0.01 against a
    # nearest neighbour 0.71 away -- which asserts that no condition tells you
    # anything about any other. The GP then explains the whole dataset as noise and
    # returns its prior mean for every candidate, so every predicted value on the
    # bench plan comes out identical and the acquisition function ranks on nothing.
    # That degenerate fit hit 7 of 45 rounds on Buchwald-Hartwig before this bound.
    lo, hi, start = 1e-2, 1e2, 1.0
    if len(X) > 1:
        d = np.linalg.norm(X[:, None, :] - X[None, :, :], axis=2)
        off = d[~np.eye(len(X), dtype=bool)]
        positive = off[off > 0]
        if positive.size:
            lo, hi = 0.5 * float(positive.min()), 10.0 * float(off.max())
            start = float(np.median(positive))

    # Noise is capped at half the variance. ``normalize_y`` scales y to unit
    # variance, so a WhiteKernel free to reach 1.0 can absorb *all* of it, and
    # "this data is pure noise" becomes an always-available explanation that wins
    # on a handful of points by a hair: on an 8-point run it scored a marginal
    # likelihood of -11.35 against -11.38 for a model with real signal, and won.
    # The consequence is not subtle -- the GP stopped fitting even its own training
    # points, predicting 43.1 for a measured 2.1 and for a measured 66.5. Capping
    # the noise is a prior, deliberately: it asserts that at least half the spread
    # in a scientist's readout is structure, and if that were false there would be
    # nothing here worth optimising.
    kernel = ConstantKernel(1.0, (1e-3, 1e3)) * Matern(
        length_scale=start, length_scale_bounds=(lo, hi), nu=2.5
    ) + WhiteKernel(1e-2, (1e-6, 5e-1))
    gp = GaussianProcessRegressor(
        kernel=kernel,
        alpha=0.0,  # the WhiteKernel carries the noise term
        normalize_y=True,
        n_restarts_optimizer=3,
        random_state=seed,
    )
    return gp.fit(X, y)


def predict(gp: GaussianProcessRegressor, X_pool: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Posterior mean and standard deviation over the candidate pool."""
    mu, sd = gp.predict(np.asarray(X_pool, dtype=float), return_std=True)
    return mu, sd
