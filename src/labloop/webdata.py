"""The shapes the interface reads.

One module, so the static benchmark export and the live server cannot drift apart.
Nothing here fits a model or spends budget: it is pure shaping of state that already
exists, which is why a page load costs no GP fit.

A stored run keeps the inputs and the predictions as they were made -- never derived
state. Predictions are recorded at the moment the batch was chosen, because a plan
re-derived later from a better-informed model is not what the scientist was told to
run, and an audit trail that edits its own past is worthless.
"""

from __future__ import annotations

import numpy as np

from .benchplan import ROWS, well_names
from .space import ConditionSpace

# Above this a per-round posterior over the whole pool stops being a reasonable thing
# to keep in a JSON file, so the heatmap is dropped rather than the run.
MAX_SURFACE_POOL = 20_000


def fmt_level(value) -> str:
    """One spelling for a condition value, used on both sides of every lookup."""
    if isinstance(value, (int, float, np.integer, np.floating)):
        return f"{float(value):g}"
    return str(value)


def levels_of(space: ConditionSpace) -> dict[str, list[str]]:
    """The distinct values of each variable, in an order a human would expect."""
    out: dict[str, list[str]] = {}
    for v in space.variables:
        col = space.table[v.name]
        if v.kind == "continuous":
            out[v.name] = [fmt_level(x) for x in np.unique(col.to_numpy(dtype=float))]
        else:
            out[v.name] = [fmt_level(x) for x in sorted(set(col.astype(str)))]
    return out


def choose_slice(
    space: ConditionSpace, fixed_at: dict | None = None
) -> tuple[str, str, dict[str, str]]:
    """Two variables for the heatmap axes, the rest held fixed.

    The two with the most levels carry the most information per pixel. The others are
    held at the best condition found so far, which is the slice a scientist actually
    cares about; with nothing found yet they sit at their first level.
    """
    levels = levels_of(space)
    names = [v.name for v in space.variables]
    if len(names) == 1:
        return names[0], names[0], {}

    ranked = sorted(names, key=lambda n: (-len(levels[n]), names.index(n)))
    row_var, col_var = ranked[0], ranked[1]
    fixed = {
        n: (
            fmt_level(fixed_at[n])
            if fixed_at and n in fixed_at
            else levels[n][0]
        )
        for n in names
        if n not in (row_var, col_var)
    }
    return row_var, col_var, fixed


def slice_payload(
    space: ConditionSpace, row_var: str, col_var: str, fixed: dict[str, str]
) -> dict:
    """A grid of pool indices: rows x columns, -1 where the combination is absent."""
    table = space.table
    mask = np.ones(len(table), dtype=bool)
    for name, value in fixed.items():
        mask &= np.array([fmt_level(x) == value for x in table[name]])

    rows = levels_of(space)[row_var]
    cols = levels_of(space)[col_var]
    pos = {
        (fmt_level(table.at[i, row_var]), fmt_level(table.at[i, col_var])): int(i)
        for i in np.flatnonzero(mask)
    }
    return {
        "rowVar": row_var,
        "colVar": col_var,
        "fixed": fixed,
        "rows": rows,
        "cols": cols,
        "index": [[pos.get((r, c), -1) for c in cols] for r in rows],
    }


def _grid(values: list[float] | None, index: list[list[int]]) -> list[list[float | None]] | None:
    """Lift a per-condition array onto the slice grid."""
    if values is None:
        return None
    arr = np.asarray(values, dtype=float)
    return [
        [None if i < 0 or not np.isfinite(arr[i]) else round(float(arr[i]), 3) for i in row]
        for row in index
    ]


def round_payload(stored: dict, space: ConditionSpace, index: list[list[int]]) -> dict:
    """One round: what was proposed, what came back, and what the model believed."""
    idx = [int(i) for i in stored["conditions"]]
    wells = well_names(len(idx), column=int(stored["number"]), rows=ROWS)
    results = stored.get("results")
    mu = stored.get("mu")
    sd = stored.get("sd")

    picks = []
    for k, i in enumerate(idx):
        picks.append(
            {
                "index": i,
                "well": wells[k],
                "condition": {
                    v.name: fmt_level(space.table.at[i, v.name]) for v in space.variables
                },
                "predicted": stored["predicted"][k],
                "predictedSd": stored["predictedSd"][k],
                "measured": None if results is None else results[k],
            }
        )

    return {
        "number": int(stored["number"]),
        "reason": stored.get("reason", ""),
        "timestamp": stored.get("timestamp", ""),
        "entered": results is not None,
        "picks": picks,
        "surface": (
            None
            if mu is None
            else {"mu": _grid(mu, index), "sd": _grid(sd, index)}
        ),
    }


def run_payload(state: dict, run) -> dict:
    """A stored run as the interface reads it. No model is fitted here."""
    space, goal, campaign = run.space, run.goal, run.campaign
    done = [r for r in state["rounds"] if r.get("results") is not None]

    best = run.best_condition if campaign.observed else None
    row_var, col_var, fixed = choose_slice(space, best)
    sl = slice_payload(space, row_var, col_var, fixed)

    rounds = [round_payload(r, space, sl["index"]) for r in state["rounds"]]

    # Best measured after each experiment, in the scientist's own units.
    curve: list[float] = []
    running = None
    for r in done:
        for v in r["results"]:
            running = v if running is None else (max(running, v) if goal.sign > 0 else min(running, v))
            curve.append(round(float(running), 4))

    measured = [v for r in done for v in r["results"]]
    scale_pool = list(measured)
    for r in state["rounds"]:
        if r.get("mu"):
            # Already in the scientist's units: intake applies the sign on the way out
            # and nothing downstream flips it again.
            scale_pool.extend(v for v in r["mu"] if v is not None and np.isfinite(v))
    lo = float(min(scale_pool)) if scale_pool else 0.0
    hi = float(max(scale_pool)) if scale_pool else 1.0
    if hi <= lo:
        hi = lo + 1.0

    return {
        "id": state["id"],
        "created": state["created"],
        "updated": state.get("updated", state["created"]),
        "title": state["spec"].get("title", "Untitled run"),
        "description": state["spec"].get("description", ""),
        "objective": goal.name,
        "unit": goal.unit,
        "direction": goal.direction,
        "target": goal.target,
        "poolSize": len(space),
        "batchSize": campaign.batch_size,
        "policy": campaign.policy,
        "nSeed": campaign.n_seed,
        "variables": [
            {"name": v.name, "kind": v.kind, "levels": levels_of(space)[v.name]}
            for v in space.variables
        ],
        "slice": sl,
        "rounds": rounds,
        "curve": curve,
        "scale": {"min": round(lo, 3), "max": round(hi, 3)},
        "experimentsUsed": len(campaign.observed),
        "roundsEntered": len(done),
        "best": (
            None
            if best is None
            else {
                "condition": {k: fmt_level(v) for k, v in best.items()},
                "value": round(float(run.best_value), 4),
                "experiments": len(campaign.observed),
            }
        ),
        "spread": state.get("spread"),
        # What the last entered round actually bought, against the best before it.
        # Read next to the spread: a gain smaller than the assay's own noise is not
        # a gain, and this is the only pair of numbers that says so.
        "lastGain": (
            None
            if len(done) < 2 or not curve
            else round(
                abs(curve[-1] - curve[-1 - len(done[-1]["results"])]),
                4,
            )
        ),
        "goalReached": bool(campaign.observed) and goal.reached(run.best_value),
        "report": run.report(),
    }


def summary(state: dict) -> dict:
    """One line per run, for the history list. Reads the file, fits nothing."""
    done = [r for r in state["rounds"] if r.get("results") is not None]
    measured = [v for r in done for v in r["results"]]
    spec = state["spec"]
    goal = spec.get("objective") or spec.get("goal") or {}
    if isinstance(goal, str):
        goal = {"name": goal}
    maximise = not str(goal.get("direction", "maximise")).startswith("min")
    best = None
    if measured:
        best = max(measured) if maximise else min(measured)
    return {
        "id": state["id"],
        "created": state["created"],
        "updated": state.get("updated", state["created"]),
        "title": spec.get("title", "Untitled run"),
        "description": spec.get("description", ""),
        "objective": goal.get("name", "outcome"),
        "unit": goal.get("unit", ""),
        "direction": goal.get("direction", "maximise"),
        "target": goal.get("target"),
        "variables": [v.get("name", "?") for v in spec.get("variables", [])],
        "roundsEntered": len(done),
        "experimentsUsed": len(measured),
        "best": None if best is None else round(float(best), 4),
        "pending": len(state["rounds"]) > len(done),
    }
