"""The API over the loop: storage, the round state machine, and the payload.

The run id tests are the ones that matter. An id becomes a filename, so it is the
only user input here that reaches the filesystem.
"""

from __future__ import annotations

import json

import pytest

from labloop import server
from labloop.intake import rebuild
from labloop.webdata import choose_slice, levels_of, run_payload, summary

SPEC = {
    "title": "Amide coupling",
    "description": "a test run",
    "objective": {"name": "yield", "unit": "%", "direction": "maximise", "target": 85},
    "batch_size": 4,
    "variables": [
        {"name": "temperature", "kind": "continuous", "low": 20, "high": 80, "steps": 4},
        {"name": "catalyst", "kind": "categorical", "levels": ["HATU", "EDC", "none"]},
    ],
}


@pytest.fixture(autouse=True)
def isolated_runs(tmp_path, monkeypatch):
    """Never write a test run into the repository's own runs directory."""
    monkeypatch.setattr(server, "runs_dir", lambda: tmp_path / "runs")
    return tmp_path / "runs"


def pending_of(payload: dict) -> dict:
    return next(r for r in payload["rounds"] if not r["entered"])


# -- the id is a filename ---------------------------------------------------
@pytest.mark.parametrize(
    "bad",
    ["../etc/passwd", "a/b", "..", "", "A-Capital", "with space", "x" * 49, "/abs"],
)
def test_a_run_id_that_is_not_a_plain_slug_is_refused(bad):
    """Matched strictly rather than cleaned: a cleaner that misses one case writes
    outside the runs directory."""
    with pytest.raises(server.Problem) as e:
        server._path(bad)
    assert e.value.status == 400


def test_a_normal_id_is_accepted():
    assert server._path("amide-coupling-1a2b3c").name == "amide-coupling-1a2b3c.json"


def test_a_missing_run_is_404_not_a_crash():
    with pytest.raises(server.Problem) as e:
        server.read_state("gone")
    assert e.value.status == 404


# -- the round state machine ------------------------------------------------
def test_creating_a_run_designs_a_first_batch():
    p = server.create({"spec": SPEC})
    assert p["roundsEntered"] == 0
    assert p["experimentsUsed"] == 0
    assert len(pending_of(p)["picks"]) == SPEC["batch_size"]
    # Nothing is fitted yet, so it must be a space-filling design.
    assert "seed" in pending_of(p)["reason"]


def test_results_handed_in_at_creation_become_round_one():
    p = server.create(
        {
            "spec": SPEC,
            "resultsCsv": "temperature,catalyst,yield\n20,HATU,31.4\n80,EDC,58.9\n",
        }
    )
    assert p["roundsEntered"] == 1
    assert p["experimentsUsed"] == 2
    assert p["best"]["value"] == 58.9
    assert p["rounds"][0]["reason"] == "entered from your existing results"


def test_entering_results_advances_and_proposes_again():
    p = server.create({"spec": SPEC})
    n = len(pending_of(p)["picks"])
    q = server.enter_results(p["id"], {"number": pending_of(p)["number"], "results": [10, 20, 30, 40]})
    assert q["roundsEntered"] == 1
    assert q["experimentsUsed"] == n
    assert q["best"]["value"] == 40
    assert pending_of(q)["number"] == 2


def test_the_wrong_round_number_is_refused():
    p = server.create({"spec": SPEC})
    with pytest.raises(server.Problem) as e:
        server.enter_results(p["id"], {"number": 99, "results": [1, 2, 3, 4]})
    assert e.value.status == 409


def test_a_short_plate_is_refused_rather_than_padded():
    """Three numbers for four wells is a transcription error, and filling the gap
    with a guess would put a fabricated measurement in the audit trail."""
    p = server.create({"spec": SPEC})
    with pytest.raises(server.Problem) as e:
        server.enter_results(p["id"], {"number": 1, "results": [1, 2, 3]})
    assert e.value.status == 400


def test_a_non_number_result_is_refused():
    p = server.create({"spec": SPEC})
    with pytest.raises(server.Problem) as e:
        server.enter_results(p["id"], {"number": 1, "results": [1, 2, "n/a", 4]})
    assert e.value.status == 400


def test_undo_withdraws_the_last_round_and_what_followed_it():
    """A batch proposed after a mistyped plate was designed on data now withdrawn,
    so it cannot stand."""
    p = server.create({"spec": SPEC})
    q = server.enter_results(p["id"], {"number": 1, "results": [10, 20, 30, 40]})
    assert q["roundsEntered"] == 1 and len(q["rounds"]) == 2

    u = server.undo_last(p["id"])
    assert u["roundsEntered"] == 0
    assert u["experimentsUsed"] == 0
    assert len(u["rounds"]) == 1


def test_undo_with_nothing_entered_is_refused():
    p = server.create({"spec": SPEC})
    with pytest.raises(server.Problem) as e:
        server.undo_last(p["id"])
    assert e.value.status == 409


def test_a_bad_run_definition_comes_back_as_a_message_not_a_stack_trace():
    with pytest.raises(server.Problem) as e:
        server.create({"spec": {"variables": []}})
    assert e.value.status == 400


def test_a_result_outside_a_declared_range_names_the_variable():
    with pytest.raises((server.Problem, ValueError)) as e:
        server.create(
            {"spec": SPEC, "resultsCsv": "temperature,catalyst,yield\n800,HATU,31.4\n"}
        )
    assert "temperature" in str(e.value)


# -- storage ----------------------------------------------------------------
def test_a_run_survives_a_round_trip_through_disk():
    p = server.create({"spec": SPEC})
    server.enter_results(p["id"], {"number": 1, "results": [10, 20, 30, 40]})
    again = server.view(server.read_state(p["id"]))
    assert again["experimentsUsed"] == 4
    assert again["best"]["value"] == 40


def test_predictions_are_kept_as_they_were_made():
    """A plan re-derived later from a better-informed model is not what the
    scientist was told to run."""
    p = server.create({"spec": SPEC})
    server.enter_results(p["id"], {"number": 1, "results": [10, 20, 30, 40]})
    state = server.read_state(p["id"])
    server.enter_results(p["id"], {"number": 2, "results": [50, 60, 70, 80]})

    before = state["rounds"][1]["predicted"]
    after = server.read_state(p["id"])["rounds"][1]["predicted"]
    assert before == after


def test_an_unreadable_run_does_not_take_the_list_down(isolated_runs):
    server.create({"spec": SPEC})
    isolated_runs.mkdir(parents=True, exist_ok=True)
    (isolated_runs / "broken.json").write_text("{not json")
    assert len(server.all_states()) == 1


def test_summary_reads_the_file_without_fitting_anything():
    p = server.create({"spec": SPEC})
    server.enter_results(p["id"], {"number": 1, "results": [10, 20, 30, 40]})
    s = summary(server.read_state(p["id"]))
    assert s["best"] == 40
    assert s["roundsEntered"] == 1
    assert s["pending"] is True


# -- minimised goals --------------------------------------------------------
MIN_SPEC = {
    **SPEC,
    "objective": {"name": "impurity", "unit": "%", "direction": "minimise", "target": 1.0},
}


def test_a_minimised_goal_reports_the_lowest_value_everywhere():
    """The loop maximises internally. If the sign leaks into the payload, the
    interface shows the worst plate as the best result."""
    p = server.create({"spec": MIN_SPEC})
    q = server.enter_results(p["id"], {"number": 1, "results": [10, 2, 30, 40]})
    assert q["best"]["value"] == 2
    assert q["curve"] == [10, 2, 2, 2]


def test_a_minimised_goal_keeps_predictions_positive():
    p = server.create({"spec": MIN_SPEC})
    q = server.enter_results(p["id"], {"number": 1, "results": [10, 2, 30, 40]})
    q = server.enter_results(p["id"], {"number": 2, "results": [5, 6, 7, 8]})
    preds = [pk["predicted"] for pk in pending_of(q)["picks"] if pk["predicted"] is not None]
    assert preds and all(v > 0 for v in preds)


def test_the_goal_is_reported_as_met_in_the_right_direction():
    p = server.create({"spec": MIN_SPEC})
    q = server.enter_results(p["id"], {"number": 1, "results": [10, 0.5, 30, 40]})
    assert q["goalReached"] is True


# -- the payload ------------------------------------------------------------
def test_the_heatmap_slice_uses_the_two_richest_variables():
    p = server.create({"spec": SPEC})
    run = rebuild(server.read_state(p["id"]))
    row, col, fixed = choose_slice(run.space)
    assert {row, col} == {"temperature", "catalyst"}
    assert fixed == {}


def test_continuous_levels_are_the_grid_not_the_raw_floats():
    p = server.create({"spec": SPEC})
    run = rebuild(server.read_state(p["id"]))
    assert levels_of(run.space)["temperature"] == ["20", "40", "60", "80"]


def test_every_payload_number_survives_json():
    """NaN is not JSON. A posterior with one non-finite entry must not take the
    whole page down."""
    p = server.create({"spec": SPEC})
    server.enter_results(p["id"], {"number": 1, "results": [10, 20, 30, 40]})
    payload = server.view(server.read_state(p["id"]))
    assert json.loads(json.dumps(payload))["id"] == p["id"]


def test_a_pending_round_is_not_counted_as_done():
    p = server.create({"spec": SPEC})
    run = rebuild(server.read_state(p["id"]))
    # The proposed batch spends no budget until its results come back.
    assert run.n_observed == 0
    assert run.campaign.oracle.calls == 0
    assert run_payload(server.read_state(p["id"]), run)["experimentsUsed"] == 0
