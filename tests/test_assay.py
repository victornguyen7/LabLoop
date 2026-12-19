"""The assay objective: Z-prime from control replicates, and repeatability.

The point of optimising Z-prime rather than raw signal is that the loudest
condition is not the best assay. If these tests ever show the two optima
coinciding, the second hidden surface has stopped doing anything and the objective
is raw signal wearing a different name.
"""

from __future__ import annotations

import numpy as np
import pytest
from scipy.stats import spearmanr

from labloop import AssayOracle, Campaign, DatasetOracle, signal_to_background, zprime
from labloop.benchmark import repeatability, sweep
from labloop.datasets import campaign_inputs
from labloop.objectives import FLOOR

SUBSET = {"aryl_halide": "2-iodopyridine"}  # ~264 conditions, keeps the suite fast


# -- the formula ------------------------------------------------------------
def test_zprime_matches_the_published_definition():
    """1 - 3(sd_pos + sd_neg) / |mean_pos - mean_neg|, by hand."""
    # 3 * (10 + 5) / 1000 = 0.045
    assert zprime(1100.0, 10.0, 100.0, 5.0) == pytest.approx(0.955)


def test_zprime_is_signed_by_usability_not_by_direction():
    """A separation smaller than the scatter is a failed assay, and the sign says
    so. Swapping the controls must not change the verdict."""
    bad = zprime(110.0, 40.0, 100.0, 40.0)
    assert bad < 0
    assert zprime(100.0, 40.0, 110.0, 40.0) == pytest.approx(bad)


def test_zprime_is_bounded():
    """Unbounded negatives would dominate a GP fitted on a handful of points."""
    assert zprime(100.0, 50.0, 100.0, 50.0) == FLOOR  # no separation at all
    assert zprime(1000.0, 0.0, 0.0, 0.0) == 1.0  # perfect, never above 1


def test_signal_to_background_ignores_scatter():
    """Which is exactly why it is not the default: a 50-fold window with 50% CV
    is still an assay nobody can run."""
    assert signal_to_background(5000.0, 100.0) == pytest.approx(50.0)
    assert zprime(5000.0, 2500.0, 100.0, 50.0) < 0  # same 50-fold window, unusable


# -- the oracle -------------------------------------------------------------
@pytest.fixture(scope="module")
def assay() -> AssayOracle:
    space, oracle = campaign_inputs("buchwald_hartwig", subset=SUBSET, objective="zprime", seed=0)
    return oracle


def test_assay_quality_is_not_a_relabelled_signal(assay: AssayOracle):
    """The whole reason Z-prime exists. Two independent hidden surfaces, so a
    condition can read loud and still be too variable to use.

    The claim tested is the general one -- that ranking by signal is not ranking by
    Z-prime, so an optimiser chasing signal walks past the best assay. On the full
    3,955-condition pool the two argmaxes land on different conditions outright
    (Z-prime 0.91 at a mid-signal condition, 0.72 at the loudest one); on a small
    subset they can coincide by chance, which is why the invariant is the ordering
    rather than the single best cell.
    """
    rho = spearmanr(assay.mean_pos, assay.truth(range(len(assay.X)))).statistic
    assert rho < 0.9

    # Concretely: some loud conditions are worse assays than some quiet ones.
    z = assay.truth(range(len(assay.X)))
    loud = assay.mean_pos > np.median(assay.mean_pos)
    assert z[loud].min() < z[~loud].max()


def test_the_surface_is_the_problem_and_does_not_move_between_seeds():
    """Twenty seeds must be twenty campaigns on one assay, not one campaign on
    twenty assays -- otherwise the benchmark's optimum means nothing."""
    a = AssayOracle(np.random.default_rng(1).random((80, 4)), seed=0)
    b = AssayOracle(np.random.default_rng(1).random((80, 4)), seed=7)
    assert a.true_optimum == b.true_optimum
    assert np.array_equal(a.truth(range(80)), b.truth(range(80)))


def test_the_measurement_moves_between_seeds(assay: AssayOracle):
    """Same condition, different seed, different readout -- four replicates
    estimate a standard deviation poorly and that is the measurement noise."""
    i = assay.true_argmax
    one = AssayOracle(assay.X, seed=1).run([i])[0]
    two = AssayOracle(assay.X, seed=2).run([i])[0]
    assert one != two


def test_a_standard_deviation_needs_two_replicates(assay: AssayOracle):
    with pytest.raises(ValueError, match="two replicates"):
        AssayOracle(assay.X, n_replicates=1)


def test_truth_spends_no_budget(assay: AssayOracle):
    """Scoring is not an experiment. Same boundary as the dataset oracle."""
    before = assay.calls
    assay.truth([0, 1, 2])
    assert assay.calls == before


# -- repeatability ----------------------------------------------------------
def test_repeatability_reports_the_measurement_spread(assay: AssayOracle):
    r = repeatability(assay, assay.true_argmax, n=8)
    assert r["replicates"] == 8
    assert r["sd"] > 0
    assert r["range"] == pytest.approx(r["max"] - r["min"])


def test_replicates_cost_bench_time(assay: AssayOracle):
    """Eight repeats is eight experiments. Charging nothing for them would be the
    same leak the oracle boundary exists to prevent."""
    before = assay.calls
    repeatability(assay, 0, n=8)
    assert assay.calls == before + 8


def test_a_noiseless_replay_has_no_spread_to_report():
    """Not a bug to hide: the published table holds one measurement per condition,
    so there is nothing to re-measure. That is why the noise study exists."""
    r = repeatability(DatasetOracle(np.arange(10.0)), 3, n=5)
    assert r["sd"] == 0.0
    assert r["mean"] == 3.0


# -- end to end -------------------------------------------------------------
def test_a_campaign_can_optimise_assay_quality():
    space, oracle = campaign_inputs("buchwald_hartwig", subset=SUBSET, objective="zprime", seed=0)
    c = Campaign(space, oracle, objective="zprime", batch_size=8, policy="labloop", seed=0)
    c.run(4)
    assert oracle.calls == 32
    # It found a usable assay, and did not claim one better than exists.
    assert c.best_value >= 0.5
    assert oracle.truth([c.best_index])[0] <= oracle.true_optimum


def test_truth_scored_curves_never_exceed_the_sealed_optimum():
    """The measured Z-prime can and does climb above the true optimum -- lucky
    replicate draws. Scored against truth it cannot, and that is the curve the
    headline is allowed to quote."""
    sw = sweep(
        dataset="buchwald_hartwig",
        policies=("labloop",),
        n_seeds=3,
        batch_size=8,
        n_rounds=3,
        subset=SUBSET,
        objective="zprime",
        score="truth",
        verbose=False,
    )
    assert sw.curves["labloop"].max() <= sw.optimum


def test_an_unknown_objective_is_refused():
    with pytest.raises(KeyError, match="unknown objective"):
        campaign_inputs("buchwald_hartwig", subset=SUBSET, objective="signal_to_background")
