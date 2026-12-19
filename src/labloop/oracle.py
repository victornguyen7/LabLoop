"""The hard boundary between the model and the lab.

The model may only learn an outcome by calling ``Oracle.run``. ``oracle.calls`` is
the experiment budget counter and the number in the headline result. Three oracles
sit behind one interface, so the model code never changes.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence

import numpy as np


class Oracle(ABC):
    """Stands in for the lab. The only legal way to learn an outcome."""

    name = "oracle"

    def __init__(self) -> None:
        self.calls = 0

    def run(self, idx: Sequence[int]) -> np.ndarray:
        """Run one batch of conditions. One index = one experiment."""
        idx = list(idx)
        # Count only experiments that actually returned a readout: a batch that
        # fails to measure has not spent any bench time.
        readouts = np.asarray(self._measure(idx), dtype=float)
        self.calls += len(idx)
        return readouts

    @abstractmethod
    def _measure(self, idx: list[int]) -> np.ndarray: ...

    def reset(self) -> None:
        self.calls = 0


class DatasetOracle(Oracle):
    """The evidence: published experiments revealed one at a time.

    The outcome column lives here and nowhere else. Fitting on the whole dataset
    would mean the model already knows the optimum and the benchmark proves nothing.
    """

    name = "dataset"

    def __init__(self, y: np.ndarray, noise: float = 0.0, seed: int | None = None):
        super().__init__()
        self._y = np.asarray(y, dtype=float)
        self.noise = noise
        self._rng = np.random.default_rng(seed)

    def _measure(self, idx: list[int]) -> np.ndarray:
        vals = self._y[idx]
        if self.noise:
            vals = vals + self._rng.normal(0.0, self.noise, size=len(vals))
        return vals

    # Benchmark bookkeeping only -- never read by the model or the policies.
    @property
    def true_optimum(self) -> float:
        return float(self._y.max())

    @property
    def true_argmax(self) -> int:
        return int(self._y.argmax())

    def truth(self, idx: Sequence[int]) -> np.ndarray:
        """Noiseless value of a condition. Scoring only -- never a readout.

        Deliberately not routed through ``run``: it spends no budget and must
        never appear in ``y_obs``. Under measurement noise the best *measured*
        value overstates what was actually found, because the campaign keeps
        whichever well got the luckiest draw. Scoring the found condition
        against this column is the only way to measure that gap.
        """
        return self._y[np.asarray(idx, dtype=int)]


class ManualOracle(Oracle):
    """The real workflow: a scientist types or pastes plate results.

    Results are filed against condition indices as they come back from the bench.
    ``run`` raises for anything not yet entered, so the loop can never invent data.
    """

    name = "manual"

    def __init__(self) -> None:
        super().__init__()
        self.entered: dict[int, float] = {}

    def enter(self, results: dict[int, float]) -> None:
        self.entered.update({int(k): float(v) for k, v in results.items()})

    def pending(self, idx: Sequence[int]) -> list[int]:
        return [int(i) for i in idx if int(i) not in self.entered]

    def _measure(self, idx: list[int]) -> np.ndarray:
        missing = self.pending(idx)
        if missing:
            raise KeyError(f"no result entered yet for condition indices {missing}")
        return np.array([self.entered[int(i)] for i in idx])


class SimulatorOracle(Oracle):
    """The live demo: a hidden response surface with a known optimum.

    A smooth multivariate bump over the feature matrix, plus measurement noise.
    The optimum is known to us and hidden from the model, so a judge can watch the
    loop converge and then see the reveal.
    """

    name = "simulator"

    def __init__(
        self,
        X: np.ndarray,
        n_bumps: int = 3,
        noise: float = 0.02,
        length_scale: float | None = None,
        seed: int | None = None,
    ):
        super().__init__()
        self.X = np.asarray(X, dtype=float)
        self.noise = noise
        self._rng = np.random.default_rng(seed)

        # Centres must sit ON conditions that exist. A centre drawn uniformly from
        # the unit cube lands further from every one-hot condition than the
        # conditions lie from each other, which leaves a flat floor with a few
        # isolated spikes -- a surface no acquisition function can navigate.
        idx = self._rng.choice(len(self.X), size=min(n_bumps, len(self.X)), replace=False)
        centres = self.X[idx]

        # And the length scale has to match how far apart conditions actually are:
        # in a one-hot space neighbours are sqrt(2) apart, not 0.1.
        if length_scale is None:
            length_scale = 0.5 * self._median_spacing()
        self.length_scale = float(length_scale)

        weights = self._rng.uniform(0.4, 1.0, size=len(centres))
        weights[0] = 1.0  # the global optimum sits on the first centre
        d2 = ((self.X[:, None, :] - centres[None, :, :]) ** 2).sum(axis=2)
        surface = (weights * np.exp(-d2 / (2 * self.length_scale**2))).sum(axis=1)
        lo, hi = surface.min(), surface.max()
        self._truth = (surface - lo) / (hi - lo if hi > lo else 1.0)

    def _median_spacing(self, cap: int = 400) -> float:
        """Median distance between conditions, from a subsample for large pools."""
        n = min(cap, len(self.X))
        sub = self.X[self._rng.choice(len(self.X), size=n, replace=False)]
        d = np.linalg.norm(sub[:, None, :] - sub[None, :, :], axis=2)
        off = d[~np.eye(n, dtype=bool)]
        med = float(np.median(off)) if off.size else 1.0
        return med if med > 0 else 1.0

    def _measure(self, idx: list[int]) -> np.ndarray:
        return self._truth[idx] + self._rng.normal(0.0, self.noise, size=len(idx))

    @property
    def true_optimum(self) -> float:
        return float(self._truth.max())

    @property
    def true_argmax(self) -> int:
        return int(self._truth.argmax())

    def truth(self, idx: Sequence[int]) -> np.ndarray:
        """Noiseless surface value. Scoring only -- never a readout."""
        return self._truth[np.asarray(idx, dtype=int)]
