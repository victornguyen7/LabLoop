"""The hard boundary between the model and the lab.

The model may only learn an outcome by calling ``Oracle.run``. ``oracle.calls`` is
the experiment budget counter and the number in the headline result. Three oracles
sit behind one interface, so the model code never changes.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence

import numpy as np

from .objectives import zprime


def _median_spacing(X: np.ndarray, rng: np.random.Generator, cap: int = 400) -> float:
    """Median distance between conditions, from a subsample for large pools.

    A hidden surface needs a length scale that matches how far apart conditions
    actually are: in a one-hot space neighbours are sqrt(2) apart, not 0.1.
    """
    n = min(cap, len(X))
    sub = X[rng.choice(len(X), size=n, replace=False)]
    d = np.linalg.norm(sub[:, None, :] - sub[None, :, :], axis=2)
    off = d[~np.eye(n, dtype=bool)]
    med = float(np.median(off)) if off.size else 1.0
    return med if med > 0 else 1.0


def _bump_surface(
    X: np.ndarray,
    rng: np.random.Generator,
    n_bumps: int = 3,
    length_scale: float | None = None,
    spacing: float | None = None,
) -> tuple[np.ndarray, float]:
    """A smooth multivariate bump surface over the conditions, scaled to [0, 1].

    Centres must sit ON conditions that exist. A centre drawn uniformly from the
    unit cube lands further from every one-hot condition than the conditions lie
    from each other, which leaves a flat floor with a few isolated spikes -- a
    surface no acquisition function can navigate. The global optimum sits on the
    first centre.
    """
    idx = rng.choice(len(X), size=min(n_bumps, len(X)), replace=False)
    centres = X[idx]
    if length_scale is None:
        length_scale = 0.5 * (spacing if spacing is not None else _median_spacing(X, rng))
    weights = rng.uniform(0.4, 1.0, size=len(centres))
    weights[0] = 1.0
    d2 = ((X[:, None, :] - centres[None, :, :]) ** 2).sum(axis=2)
    surface = (weights * np.exp(-d2 / (2 * float(length_scale) ** 2))).sum(axis=1)
    lo, hi = surface.min(), surface.max()
    return (surface - lo) / (hi - lo if hi > lo else 1.0), float(length_scale)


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
        self._truth, self.length_scale = _bump_surface(
            self.X, self._rng, n_bumps, length_scale=length_scale
        )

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


class AssayOracle(Oracle):
    """Assay quality as the objective: Z-prime measured from control wells.

    One experiment = one condition run with ``n_replicates`` positive and negative
    control wells, and the readout is the Z-prime those wells give. This is the
    oracle that makes the controls on the bench plan load-bearing rather than
    decorative.

    Two *independent* hidden surfaces, not one: a signal window and a variability
    surface. So a condition can read loud and still be unusable, and the optimum of
    Z-prime is not the optimum of raw signal. That is the entire reason Z-prime
    exists, and optimising signal alone would walk straight past it.

    Honesty note for the slide: the published HTE tables carry no control
    replicates -- every condition appears exactly once -- so there is no real-data
    Z-prime to replay. This readout is simulated over a real condition space. Say
    so; the yield benchmark is the one that rests on published measurements.
    """

    name = "assay"

    def __init__(
        self,
        X: np.ndarray,
        n_replicates: int = 4,
        background: float = 100.0,
        window: float = 900.0,
        cv_low: float = 0.02,
        cv_high: float = 0.25,
        n_bumps: int = 3,
        seed: int | None = None,
        surface_seed: int = 0,
    ):
        super().__init__()
        if n_replicates < 2:
            raise ValueError("a standard deviation needs at least two replicates per control")
        self.X = np.asarray(X, dtype=float)
        self.n_replicates = int(n_replicates)
        self.background = float(background)

        # The surface is the *problem* and must not move between seeds, or the
        # benchmark compares policies on twenty different assays and its optimum
        # means nothing. Only the measurement draw is seed-specific.
        surface_rng = np.random.default_rng(surface_seed)
        # One spacing estimate shared by both surfaces: they live on the same pool,
        # and drawing it twice would only burn rng draws.
        spacing = _median_spacing(self.X, surface_rng)
        signal, self.length_scale = _bump_surface(self.X, surface_rng, n_bumps, spacing=spacing)
        rough, _ = _bump_surface(self.X, surface_rng, n_bumps, spacing=spacing)
        self._rng = np.random.default_rng(seed)

        self.mean_pos = self.background + float(window) * signal
        # The negative control shares the condition's variability: same buffer,
        # same plate, same pipetting.
        self.cv = cv_low + (cv_high - cv_low) * rough
        self._sd_pos = self.cv * self.mean_pos
        self._sd_neg = self.cv * self.background
        self._truth = np.asarray(
            zprime(self.mean_pos, self._sd_pos, self.background, self._sd_neg), dtype=float
        )

    def controls(self, i: int) -> tuple[np.ndarray, np.ndarray]:
        """The positive and negative control readouts for one condition.

        Spends no budget: ``run`` is what counts experiments. This exists so a
        bench plan can print the wells it is asking for.
        """
        n = self.n_replicates
        pos = self._rng.normal(self.mean_pos[i], self._sd_pos[i], n)
        neg = self._rng.normal(self.background, self._sd_neg[i], n)
        return pos, neg

    def _measure(self, idx: list[int]) -> np.ndarray:
        # Z-prime from the *sample* means and sds, not the true ones. Four
        # replicates estimate a standard deviation poorly, so the readout is noisy
        # even though nothing was added to it -- which is the measurement
        # uncertainty ``repeatability`` reports.
        out = []
        for i in idx:
            pos, neg = self.controls(int(i))
            out.append(
                zprime(pos.mean(), pos.std(ddof=1), neg.mean(), neg.std(ddof=1))
            )
        return np.asarray(out, dtype=float)

    @property
    def true_optimum(self) -> float:
        return float(self._truth.max())

    @property
    def true_argmax(self) -> int:
        return int(self._truth.argmax())

    def truth(self, idx: Sequence[int]) -> np.ndarray:
        """Z-prime from the true control distributions. Scoring only."""
        return self._truth[np.asarray(idx, dtype=int)]
