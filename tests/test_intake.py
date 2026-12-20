"""Taking a scientist's own run in: pool, matching, direction, and the plan out.

The validation tests are the point of this file. Everything here is user input
typed by hand at a bench, and the two ways to lose a scientist's data are to drop a
row that did not match and to clamp a value that was a typo.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from labloop.intake import Goal, candidate_pool, load_run, match_results

RUN = {
    "title": "Amide coupling",
    "objective": {"name": "yield", "unit": "%", "direction": "maximise", "target": 85},
    "batch_size": 4,
    "variables": [
        {"name": "temperature", "kind": "continuous", "low": 20, "high": 80, "steps": 7},
        {"name": "catalyst", "kind": "categorical", "levels": ["HATU", "EDC", "none"]},
    ],
}

RESULTS = pd.DataFrame(
    {
        "temperature": [20, 50, 80, 50],
        "catalyst": ["HATU", "HATU", "EDC", "none"],
        "yield": [31.4, 58.9, 44.0, 2.1],
    }
)


# -- the pool ---------------------------------------------------------------
def test_pool_is_every_combination():
    space = candidate_pool(RUN["variables"])
    assert len(space) == 7 * 3
    assert [v.name for v in space.variables] == ["temperature", "catalyst"]
    assert space.X.shape == (21, 4)  # 1 scaled continuous + 3 one-hot


def test_a_pool_that_would_explode_is_refused():
    """A cartesian product explodes quietly. Six continuous variables at the default
    resolution is already 117,649 candidates."""
    huge = [
        {"name": f"v{i}", "kind": "continuous", "low": 0, "high": 1, "steps": 20}
        for i in range(5)
    ]
    with pytest.raises(ValueError, match="over the"):
        candidate_pool(huge)


def test_a_backwards_range_is_refused():
    with pytest.raises(ValueError, match="high greater than low"):
        candidate_pool([{"name": "t", "kind": "continuous", "low": 80, "high": 20}])


# -- matching the scientist's rows ------------------------------------------
def test_results_are_matched_onto_the_pool():
    space = candidate_pool(RUN["variables"])
    found = match_results(space, RESULTS, Goal(name="yield"))
    assert len(found) == 4
    assert max(found.values()) == 58.9


def test_an_off_grid_value_is_snapped_not_dropped():
    """The scientist ran 47 C; the grid holds 40 and 50. Refusing the row would throw
    away a real experiment."""
    space = candidate_pool(RUN["variables"])
    df = pd.DataFrame({"temperature": [47], "catalyst": ["HATU"], "yield": [61.8]})
    found = match_results(space, df, Goal(name="yield"))
    assert len(found) == 1
    assert space.describe(next(iter(found)))["temperature"] == 50.0


def test_a_value_outside_the_declared_range_is_refused():
    """Clamping 800 to 80 would bury a typo in an experiment that then steers the
    whole campaign."""
    space = candidate_pool(RUN["variables"])
    df = pd.DataFrame({"temperature": [800], "catalyst": ["HATU"], "yield": [61.8]})
    with pytest.raises(ValueError, match="outside its declared range"):
        match_results(space, df, Goal(name="yield"))


def test_an_undeclared_level_is_refused_by_name():
    space = candidate_pool(RUN["variables"])
    df = pd.DataFrame({"temperature": [50], "catalyst": ["T3P"], "yield": [61.8]})
    with pytest.raises(ValueError, match="T3P"):
        match_results(space, df, Goal(name="yield"))


def test_a_missing_column_says_which():
    space = candidate_pool(RUN["variables"])
    with pytest.raises(ValueError, match="missing columns"):
        match_results(space, RESULTS.drop(columns=["catalyst"]), Goal(name="yield"))


def test_replicates_are_averaged_not_overwritten():
    """A repeated condition is a measurement of the same thing. Keeping only the last
    row discards the replicate that made the mean worth trusting."""
    space = candidate_pool(RUN["variables"])
    df = pd.DataFrame(
        {
            "temperature": [50, 50, 50],
            "catalyst": ["HATU"] * 3,
            "yield": [50.0, 60.0, 70.0],
        }
    )
    found = match_results(space, df, Goal(name="yield"))
    assert len(found) == 1
    assert next(iter(found.values())) == pytest.approx(60.0)

    # ...and their spread survives the averaging, because it is the only measurement
    # of assay noise there is: a round-to-round gain under it is not a result.
    run = load_run(RUN, df)
    assert run.spread["sd"] == pytest.approx(10.0)  # sd of 50, 60, 70
    assert run.spread["conditions"] == 1
    assert run.spread["measurements"] == 3
    assert load_run(RUN, RESULTS).spread is None  # nothing run twice


# -- the goal ---------------------------------------------------------------
def test_direction_must_be_one_of_two_things():
    with pytest.raises(ValueError, match="maximise or minimise"):
        Goal(name="yield", direction="sideways")


def test_a_target_is_read_in_the_right_direction():
    assert Goal(name="yield", direction="maximise", target=85).reached(90)
    assert not Goal(name="yield", direction="maximise", target=85).reached(80)
    assert Goal(name="impurity", direction="minimise", target=5).reached(3)
    assert not Goal(name="impurity", direction="minimise", target=5).reached(8)


def test_minimising_reports_the_lowest_value_as_best():
    """The loop only maximises, so a minimised goal is negated on the way in. If the
    sign leaks, the run reports its worst experiment as its best."""
    spec = dict(RUN)
    spec["objective"] = {"name": "impurity", "direction": "minimise", "target": 1.0}
    df = RESULTS.rename(columns={"yield": "impurity"})
    r = load_run(spec, df)
    assert r.best_value == 2.1  # the lowest impurity, not the highest
    assert r.best_condition["catalyst"] == "none"


def test_minimising_hands_back_predictions_in_the_scientists_units():
    spec = dict(RUN)
    spec["objective"] = {"name": "impurity", "direction": "minimise"}
    r = load_run(spec, RESULTS.rename(columns={"yield": "impurity"}))
    plan = r.next_round()
    samples = plan[plan["role"] == "sample"]
    # Negated predictions would come back below zero on this data.
    assert (samples["predicted"] > 0).all()
    assert (samples["predicted_sd"] > 0).all()


# -- end to end -------------------------------------------------------------
def test_a_run_with_results_proposes_unseen_conditions():
    r = load_run(RUN, RESULTS)
    assert r.n_observed == 4
    plan = r.next_round()
    samples = plan[plan["role"] == "sample"]
    assert len(samples) == RUN["batch_size"]
    assert set(samples["condition_index"]).isdisjoint(r.campaign.observed)


def test_a_run_with_no_results_still_gives_a_starting_plate():
    """Nothing to fit yet, so it must hand back a space-filling design rather than
    refusing to start."""
    r = load_run(RUN, None)
    assert r.n_observed == 0
    plan = r.next_round()
    assert len(plan[plan["role"] == "sample"]) == RUN["batch_size"]
    assert "space-filling" in r.report()


def test_the_plan_is_not_filed_as_history():
    """A proposal sitting in the audit trail as though it had been run is the one
    thing the record must never show."""
    r = load_run(RUN, RESULTS)
    before = len(r.campaign.rounds)
    r.next_round()
    assert len(r.campaign.rounds) == before
    assert r.n_observed == 4


def test_the_report_says_how_far_from_the_goal():
    r = load_run(RUN, RESULTS)
    r.next_round()
    text = r.report()
    assert "Still 26.1 % short of the target" in text  # 85 - 58.9
    assert "Best so far: 58.9" in text


def test_history_carries_the_entered_results_in_the_right_units():
    spec = dict(RUN)
    spec["objective"] = {"name": "impurity", "direction": "minimise"}
    r = load_run(spec, RESULTS.rename(columns={"yield": "impurity"}))
    h = r.history()
    assert sorted(h["impurity"].tolist()) == [2.1, 31.4, 44.0, 58.9]


def test_the_model_fits_its_own_training_points():
    """The guard on the degenerate fit. With the noise free to absorb the whole
    variance the GP predicted one constant everywhere -- 43.1 for a measured 2.1 and
    for a measured 66.5 -- and the acquisition function then ranked on nothing."""
    from labloop.surrogate import fit_gp, predict

    r = load_run(RUN, RESULTS)
    X = r.space.X[np.asarray(r.campaign.observed, dtype=int)]
    y = np.asarray(r.campaign.y_obs, dtype=float)
    fitted, _ = predict(fit_gp(X, y, seed=0), X)
    spread = float(y.max() - y.min())
    assert float(np.sqrt(((fitted - y) ** 2).mean())) < 0.5 * spread
