"""The benchmark harness: shapes, censoring, and that the loop beats random.

The censoring tests exist because the first version of ``summary`` took the median
over only the seeds that reached the target, which made random look twice as fast
as the model. That is survivorship bias and it is the single easiest way for this
benchmark to lie.
"""

from __future__ import annotations

import numpy as np
import pytest

from labloop.benchmark import Sweep, sweep

SUBSET = {"aryl_halide": "2-iodopyridine"}  # ~264 conditions, keeps the suite fast


def make_sweep(curves: dict[str, np.ndarray], optimum: float = 100.0) -> Sweep:
    n_seeds, n_exp = next(iter(curves.values())).shape
    return Sweep(
        dataset="synthetic",
        objective="yield",
        curves=curves,
        optimum=optimum,
        pool_size=1000,
        batch_size=1,
        n_rounds=n_exp,
        seeds=list(range(n_seeds)),
    )


# -- censoring --------------------------------------------------------------
def test_unreached_seeds_are_censored_not_dropped():
    """Two seeds arrive at experiment 2, eight never arrive.

    Median over the arrivals alone would be 2 -- a policy that works 20% of the
    time reported as the fastest in the field. Over all ten seeds it is censored.
    """
    curves = np.zeros((10, 10))
    curves[:2, 1:] = 100.0  # two seeds hit the optimum at experiment 2
    sw = make_sweep({"lucky": curves})

    n = sw.experiments_to_target("lucky")
    assert np.isfinite(n).sum() == 2
    assert np.nanmin(n) == 2
    assert np.isinf(sw.median_to_target("lucky")), "fewer than half arrived: median is censored"


def test_median_is_finite_when_most_seeds_arrive():
    curves = np.zeros((10, 10))
    curves[:, 4:] = 100.0  # every seed clears the bar at experiment 5
    sw = make_sweep({"steady": curves})
    assert sw.median_to_target("steady") == 5.0


def test_summary_reports_the_reached_count_beside_the_median():
    curves = np.zeros((10, 10))
    curves[:3, 1:] = 100.0
    sw = make_sweep({"lucky": curves})
    row = sw.summary().loc["lucky"]
    assert row["reached_target"] == "3/10"
    assert row["median_to_target"] == ">10"  # censored, never a bare number


def test_target_band_tracks_the_optimum():
    sw = make_sweep({"p": np.zeros((2, 4))}, optimum=80.0)
    assert sw.target(0.05) == pytest.approx(76.0)
    assert sw.target(0.25) == pytest.approx(60.0)


# -- the sweep itself -------------------------------------------------------
@pytest.fixture(scope="module")
def small_sweep() -> Sweep:
    return sweep(
        dataset="buchwald_hartwig",
        policies=("labloop", "random"),
        n_seeds=5,
        batch_size=6,
        n_rounds=5,
        subset=SUBSET,
        verbose=False,
    )


def test_curves_have_one_entry_per_experiment(small_sweep):
    for arr in small_sweep.curves.values():
        assert arr.shape == (5, 30)


def test_best_so_far_never_decreases(small_sweep):
    for policy, arr in small_sweep.curves.items():
        assert np.all(np.diff(arr, axis=1) >= -1e-9), f"{policy} curve went down"


def test_no_policy_exceeds_the_sealed_optimum(small_sweep):
    """If a curve passes the oracle's true maximum, the boundary has leaked."""
    for policy, arr in small_sweep.curves.items():
        assert arr.max() <= small_sweep.optimum + 1e-9, f"{policy} beat the ground truth"


def test_the_loop_beats_random_on_real_data(small_sweep):
    final = {p: arr[:, -1].mean() for p, arr in small_sweep.curves.items()}
    assert final["labloop"] > final["random"]


def test_headline_reports_censoring_rather_than_a_lucky_median():
    curves = np.zeros((10, 10))
    curves[:2, 1:] = 100.0
    sw = make_sweep({"labloop": curves})
    assert "Fewer than half" in sw.headline()


# -- encoding regressions ---------------------------------------------------
def test_missing_level_becomes_a_control_well_not_a_gap():
    """pandas 3 stopped rendering NaN as the string "nan" on ``astype(str)``.

    That silently un-labelled the no-ligand control wells in the Suzuki table and
    then crashed level sorting on mixed float/str. A control is a real condition.
    """
    from labloop.datasets import campaign_inputs

    space, _ = campaign_inputs("suzuki_miyaura")
    ligand = next(v for v in space.variables if v.name == "ligand")
    assert "None" in ligand.levels
    assert all(isinstance(level, str) for level in ligand.levels)


def test_every_condition_is_encoded_exactly_once_per_variable():
    """No all-zero one-hot rows: a condition the kernel cannot place."""
    from labloop.datasets import campaign_inputs

    space, _ = campaign_inputs("suzuki_miyaura")
    start = 0
    for v in space.variables:
        block = space.X[:, start : start + v.n_features]
        assert np.all(block.sum(axis=1) == 1.0), f"{v.name} has unencoded conditions"
        start += v.n_features
    assert start == space.X.shape[1]


def test_unknown_level_raises_rather_than_encoding_zeros():
    import pandas as pd

    from labloop.space import ConditionSpace, Variable

    table = pd.DataFrame({"solvent": ["DMF", "MeCN", "THF"]})
    v = Variable("solvent", "categorical", levels=["DMF", "MeCN"])
    with pytest.raises(ValueError, match="not in its levels"):
        ConditionSpace([v], table)


# -- the noise study --------------------------------------------------------
def test_true_curve_matches_measured_when_there_is_no_noise():
    """The scoring path must agree with the measured path at noise zero.

    If it does not, every overstatement number in the noise study is an artefact
    of the scorer rather than of the noise.
    """
    from labloop.benchmark import run_campaign, true_curve

    measured, c = run_campaign(
        "labloop", 0, subset=SUBSET, batch_size=6, n_rounds=4, noise=0.0
    )
    assert np.allclose(measured, true_curve(c))


def test_true_curve_scores_the_condition_the_campaign_would_hand_over():
    """Under noise the reported best is a luckier number than the real one."""
    from labloop.benchmark import run_campaign, true_curve

    measured, c = run_campaign(
        "labloop", 1, subset=SUBSET, batch_size=6, n_rounds=4, noise=15.0
    )
    truth = true_curve(c)
    assert measured[-1] > truth[-1], "noise should inflate the measured best"
    # Whatever it hands over must be a condition that exists, not an interpolation.
    assert truth[-1] in set(c.oracle.truth(np.asarray(c.observed, dtype=int)))


def test_truth_spends_no_experiment_budget():
    """Scoring is bookkeeping. If it counted, the headline budget would be a lie."""
    from labloop.benchmark import run_campaign

    _, c = run_campaign("labloop", 0, subset=SUBSET, batch_size=6, n_rounds=3)
    before = c.oracle.calls
    c.oracle.truth(np.arange(10))
    assert c.oracle.calls == before == 18
