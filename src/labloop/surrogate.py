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
    kernel = ConstantKernel(1.0, (1e-3, 1e3)) * Matern(
        length_scale=1.0, length_scale_bounds=(1e-2, 1e2), nu=2.5
    ) + WhiteKernel(1e-2, (1e-6, 1e0))
    gp = GaussianProcessRegressor(
        kernel=kernel,
        alpha=0.0,  # the WhiteKernel carries the noise term
        normalize_y=True,
        n_restarts_optimizer=3,
        random_state=seed,
    )
    return gp.fit(np.asarray(X_obs, dtype=float), np.asarray(y_obs, dtype=float))


def predict(gp: GaussianProcessRegressor, X_pool: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Posterior mean and standard deviation over the candidate pool."""
    mu, sd = gp.predict(np.asarray(X_pool, dtype=float), return_std=True)
    return mu, sd
