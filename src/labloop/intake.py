"""The run a scientist actually brings: their variables, their numbers, their goal.

Everything else in this package assumes a condition pool and a sealed oracle already
exist. This is where they come from when nobody has a published dataset: a short run
definition says what can be varied and what "better" means, a CSV says what has been
run so far, and the output is the next plate to run.

    uv run labloop-suggest --run run.json --results round1.csv

The oracle here is ``ManualOracle``, which is the real workflow and the one the spec
says to build first: the scientist is the ground truth and the model may only learn
what they type back in.

Direction. The loop maximises, so a minimised goal is negated on the way in and
negated back on the way out. The sign lives in this module and nowhere else, which
is why ``Run`` owns every number shown to a human: ``campaign.y_obs`` is in internal
units and must not be printed.
"""

from __future__ import annotations

import argparse
import itertools
import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from .benchplan import bench_plan, printable
from .campaign import Campaign
from .oracle import ManualOracle
from .policies import Suggestion
from .space import ConditionSpace, Variable

DEFAULT_STEPS = 7
# A pool is a cartesian product, so it explodes quietly. Six continuous variables at
# the default resolution is already 117,649 candidates; past this the GP fit per round
# stops being interactive and the scientist wanted a plate, not a supercomputer.
MAX_POOL = 200_000


@dataclass
class Goal:
    """What the scientist is trying to achieve, in their own units."""

    name: str = "outcome"
    direction: str = "maximise"
    target: float | None = None
    unit: str = ""

    def __post_init__(self) -> None:
        self.direction = str(self.direction).lower()
        if self.direction not in ("maximise", "maximize", "minimise", "minimize"):
            raise ValueError(
                f"direction must be maximise or minimise, not {self.direction!r}"
            )

    @property
    def sign(self) -> float:
        return 1.0 if self.direction.startswith("max") else -1.0

    def reached(self, value: float) -> bool:
        if self.target is None:
            return False
        return value >= self.target if self.sign > 0 else value <= self.target

    def describe(self) -> str:
        unit = f" {self.unit}" if self.unit else ""
        bar = "" if self.target is None else f", target {self.target:g}{unit}"
        return f"{self.direction} {self.name}{unit}{bar}"


# -- the candidate pool -----------------------------------------------------
def candidate_pool(variables: list[dict]) -> ConditionSpace:
    """Every combination the scientist could run -- their reagent shelf, enumerated.

    Knowing which conditions exist is fair; knowing their outcomes is not. Continuous
    variables become a grid of ``steps`` points across the declared range, because the
    acquisition function has to rank a finite set of candidates.
    """
    if not variables:
        raise ValueError("the run defines no variables")

    axes: list[list] = []
    vs: list[Variable] = []
    for v in variables:
        name = v.get("name")
        if not name:
            raise ValueError(f"a variable has no name: {v!r}")
        kind = v.get("kind", "continuous" if "low" in v else "categorical")
        if kind == "continuous":
            lo, hi = float(v["low"]), float(v["high"])
            if not hi > lo:
                raise ValueError(f"variable {name!r} needs high greater than low")
            steps = int(v.get("steps", DEFAULT_STEPS))
            if steps < 2:
                raise ValueError(f"variable {name!r} needs at least 2 steps")
            axes.append([round(float(x), 6) for x in np.linspace(lo, hi, steps)])
            vs.append(Variable(name, "continuous", low=lo, high=hi))
        else:
            levels = sorted({str(x) for x in v["levels"]})
            if not levels:
                raise ValueError(f"variable {name!r} needs levels")
            axes.append(levels)
            vs.append(Variable(name, "categorical", levels=levels))

    size = int(np.prod([len(a) for a in axes]))
    if size > MAX_POOL:
        raise ValueError(
            f"this run enumerates {size:,} candidate conditions, over the {MAX_POOL:,} "
            "limit. Reduce `steps` on the continuous variables or drop a variable."
        )

    table = pd.DataFrame(list(itertools.product(*axes)), columns=[v.name for v in vs])
    return ConditionSpace(vs, table)


def _keys(table: pd.DataFrame, variables: list[Variable]) -> list[tuple]:
    """A hashable condition key per row, matched the same way on both sides."""
    cols = []
    for v in variables:
        if v.kind == "continuous":
            cols.append([round(float(x), 6) for x in table[v.name]])
        else:
            cols.append([str(x) for x in table[v.name]])
    return list(zip(*cols))


def _snap(results: pd.DataFrame, space: ConditionSpace) -> pd.DataFrame:
    """Move each measured continuous value onto the nearest grid point.

    A scientist ran 47 C; the grid holds 40 and 50. Refusing the row would throw away
    real data, so it is snapped -- but only inside the declared range. A value outside
    the range is a typo or a different experiment, and silently clamping it to the
    boundary would bury that.
    """
    out = results.copy()
    for v in space.variables:
        if v.kind != "continuous":
            continue
        grid = np.unique(space.table[v.name].to_numpy(dtype=float))
        vals = pd.to_numeric(out[v.name], errors="coerce").to_numpy(dtype=float)
        if np.isnan(vals).any():
            bad = out[v.name][np.isnan(vals)].tolist()
            raise ValueError(f"variable {v.name!r} has non-numeric values: {bad}")
        half = (grid[1] - grid[0]) / 2 if len(grid) > 1 else 0.0
        outside = (vals < grid[0] - half) | (vals > grid[-1] + half)
        if outside.any():
            raise ValueError(
                f"variable {v.name!r} has values outside its declared range "
                f"[{v.low:g}, {v.high:g}]: {vals[outside].tolist()}"
            )
        out[v.name] = grid[np.abs(vals[:, None] - grid[None, :]).argmin(axis=1)]
    return out


def group_results(
    space: ConditionSpace, results: pd.DataFrame, goal: Goal
) -> dict[int, list[float]]:
    """The scientist's rows, as condition index -> every measurement of it.

    Replicates are kept apart here and averaged by ``match_results``: a repeated
    condition is a measurement of the same thing, and keeping only the last row would
    quietly drop the replicate that made the mean trustworthy. Their spread is the
    only measurement of assay noise this package ever gets from real data, so it is
    carried out of here rather than discarded with the grouping.
    """
    names = [v.name for v in space.variables]
    missing = [c for c in [*names, goal.name] if c not in results.columns]
    if missing:
        raise ValueError(
            f"the results file is missing columns {missing}; it has {list(results.columns)}"
        )

    for v in space.variables:
        if v.kind == "categorical":
            unknown = sorted(set(results[v.name].astype(str)) - set(v.levels))
            if unknown:
                raise ValueError(
                    f"variable {v.name!r} has values the run does not declare: {unknown}. "
                    f"Declared levels are {v.levels}."
                )

    snapped = _snap(results, space)
    y = pd.to_numeric(snapped[goal.name], errors="coerce")
    if y.isna().any():
        raise ValueError(f"column {goal.name!r} has rows with no number in them")

    pool = {k: i for i, k in enumerate(_keys(space.table, space.variables))}
    found: dict[int, list[float]] = {}
    for key, value in zip(_keys(snapped, space.variables), y.to_numpy(dtype=float)):
        if key not in pool:  # cannot happen once snapping and levels are checked
            raise ValueError(f"condition {key} is not in the declared condition space")
        found.setdefault(pool[key], []).append(float(value))
    return found


def match_results(space: ConditionSpace, results: pd.DataFrame, goal: Goal) -> dict[int, float]:
    """Condition index -> measured outcome, replicates averaged."""
    return {i: float(np.mean(v)) for i, v in group_results(space, results, goal).items()}


def replicate_spread(grouped: dict[int, list[float]]) -> dict | None:
    """Pooled within-condition sd: the bar a round-to-round gain has to clear.

    Nothing else in the package measures it. The GP's error bars are the *model's*
    uncertainty about a condition it has never run; this is the assay's uncertainty
    about one it has run twice, and a gain smaller than it is not a result. Returns
    None when no condition was run twice, because an invented spread is worse than an
    absent one.
    """
    ss = sum(float(np.sum((np.asarray(v) - np.mean(v)) ** 2)) for v in grouped.values())
    df = sum(len(v) - 1 for v in grouped.values())
    if df < 1:
        return None
    return {
        "sd": round(float(np.sqrt(ss / df)), 4),
        "conditions": sum(1 for v in grouped.values() if len(v) > 1),
        "measurements": sum(len(v) for v in grouped.values() if len(v) > 1),
    }


# -- a run ------------------------------------------------------------------
@dataclass
class Run:
    """One scientist's run: the pool, the goal, and the campaign primed with their data."""

    goal: Goal
    space: ConditionSpace
    campaign: Campaign
    title: str = ""
    description: str = ""
    replicates: int = 0  # how many entered rows were repeats of the same condition
    spread: dict | None = None  # pooled sd of those repeats, from replicate_spread
    _last: Suggestion | None = field(default=None, repr=False)

    @property
    def n_observed(self) -> int:
        return len(self.campaign.observed)

    @property
    def best_value(self) -> float:
        """Best measured outcome, in the scientist's units."""
        return self.goal.sign * self.campaign.best_value

    @property
    def best_condition(self) -> dict | None:
        return self.campaign.best_condition

    def next_round(self, batch_size: int | None = None, controls: bool = True) -> pd.DataFrame:
        """The conditions to run next, as a plate map in the scientist's units."""
        self._last = self.campaign.propose(batch_size)
        plan = bench_plan(
            self.campaign,
            column=len(self.campaign.rounds) + 1,
            controls=controls,
            rnd=self.campaign.pending_round(),
        )
        # Back into the units the scientist reads. The spread is a width, not a
        # value, so it does not flip.
        plan["predicted"] = self.goal.sign * plan["predicted"]
        return plan

    def report(self) -> str:
        """What the model knows, and whether the goal has been met."""
        lines: list[str] = []
        if self.title:
            lines.append(self.title)
        if self.description:
            lines.append(self.description)
        lines.append(f"Goal: {self.goal.describe()}")

        unit = f" {self.goal.unit}" if self.goal.unit else ""
        if self.n_observed == 0:
            lines.append(
                "No results entered yet, so there is nothing to fit. The plan below is a "
                "space-filling design: it spreads the first batch across the whole space "
                "rather than guessing where the optimum is."
            )
            return "\n".join(lines)

        lines.append(
            f"Entered: {self.n_observed} experiments"
            + (f" ({self.replicates} of them replicates, averaged)" if self.replicates else "")
        )
        if self.spread:
            lines.append(
                f"Replicate spread: +/- {self.spread['sd']:g}{unit} "
                f"({self.spread['measurements']} measurements of "
                f"{self.spread['conditions']} condition"
                f"{'' if self.spread['conditions'] == 1 else 's'}). A round-to-round gain "
                "smaller than that is not distinguishable from the assay."
            )
        best = ", ".join(f"{k}={v}" for k, v in (self.best_condition or {}).items())
        lines.append(f"Best so far: {self.best_value:g}{unit} at {best}")

        if self.goal.target is not None:
            if self.goal.reached(self.best_value):
                lines.append(
                    f"The goal is already met by a condition you have run. The plan below "
                    f"looks for better; stopping here is a legitimate answer."
                )
            else:
                gap = abs(self.goal.target - self.best_value)
                side = "short of" if self.goal.sign > 0 else "above"
                lines.append(f"Still {gap:g}{unit} {side} the target.")

        if self.n_observed < self.campaign.n_seed:
            lines.append(
                f"Below {self.campaign.n_seed} experiments (2 per variable) the model is not "
                "fitted at all -- the plan below is still a space-filling design. Enter this "
                "round's results and the next plan will be model-designed."
            )
        elif self._last is not None and self._last.mu is not None:
            # mu is in internal units, where higher is always better.
            mu, sd = self._last.mu, self._last.sd
            top = int(np.argmax(mu))
            cond = ", ".join(f"{k}={v}" for k, v in self.space.describe(top).items())
            lines.append(
                f"The model's current best guess over the whole space is "
                f"{self.goal.sign * mu[top]:.3g} +/- {sd[top]:.2g}{unit} at {cond}"
                + (" (already run)" if top in self.campaign.observed else " (not yet run)")
            )
            lines.append(
                "That interval is the model's uncertainty, not the assay's. Repeat a "
                "condition a few times to measure the second one."
            )
        return "\n".join(lines)

    def history(self) -> pd.DataFrame:
        """Everything entered and everything predicted, timestamped, for the record."""
        h = self.campaign.history()
        for col in (self.goal.name, "predicted"):
            if col in h.columns:
                h[col] = self.goal.sign * pd.to_numeric(h[col], errors="coerce")
        return h


def load_run(
    run: dict | str | Path,
    results: pd.DataFrame | str | Path | None = None,
    batch_size: int | None = None,
    seed: int | None = 0,
) -> Run:
    """Build a primed campaign from a run definition and the results so far."""
    spec = json.loads(Path(run).read_text()) if isinstance(run, (str, Path)) else dict(run)

    goal_spec = spec.get("objective") or spec.get("goal") or {}
    if isinstance(goal_spec, str):
        goal_spec = {"name": goal_spec}
    goal = Goal(**goal_spec)

    space = candidate_pool(spec["variables"])
    campaign = Campaign(
        space,
        ManualOracle(),
        objective=goal.name,
        batch_size=int(batch_size or spec.get("batch_size", 8)),
        seed=seed,
    )

    n_rows, replicates, spread = 0, 0, None
    if results is not None:
        df = (
            results
            if isinstance(results, pd.DataFrame)
            else pd.read_csv(results)
        )
        grouped = group_results(space, df, goal)
        measured = {i: float(np.mean(v)) for i, v in grouped.items()}
        n_rows, replicates = len(df), len(df) - len(measured)
        spread = replicate_spread(grouped)
        if measured:
            idx = np.array(sorted(measured), dtype=int)
            # Negated for a minimised goal: the loop maximises, and this is the only
            # place the sign is applied.
            campaign.oracle.enter({i: goal.sign * measured[i] for i in idx})
            campaign.observe(Suggestion(idx, reason="entered from the scientist's results"))

    return Run(
        goal=goal,
        space=space,
        campaign=campaign,
        title=spec.get("title", ""),
        description=spec.get("description", ""),
        replicates=replicates,
        spread=spread,
    )


# -- cli --------------------------------------------------------------------
def main() -> None:
    p = argparse.ArgumentParser(
        description="Propose the next batch of conditions from your own run and results."
    )
    p.add_argument("--run", required=True, help="the run definition, JSON")
    p.add_argument("--results", default=None, help="what you have run so far, CSV")
    p.add_argument("--batch", type=int, default=None, help="how many conditions to propose")
    p.add_argument("--no-controls", action="store_true", help="omit the control wells")
    p.add_argument("--out", default=None, help="write the plan here as CSV")
    p.add_argument("--history", default=None, help="write the audit record here as CSV")
    a = p.parse_args()

    r = load_run(a.run, a.results, batch_size=a.batch)
    plan = r.next_round(controls=not a.no_controls)

    print(r.report())
    print()
    print(printable(plan, objective=r.goal.describe()))

    if a.out:
        plan.to_csv(a.out, index=False)
        print(f"\nwrote plan    {a.out}")
    if a.history:
        r.history().to_csv(a.history, index=False)
        print(f"wrote history {a.history}")


if __name__ == "__main__":
    main()


# -- stored runs ------------------------------------------------------------
def _num(value, sign: float = 1.0) -> float | None:
    """A JSON-safe number. NaN becomes null rather than a crash in the browser."""
    if value is None:
        return None
    v = float(value) * sign
    return None if not np.isfinite(v) else round(v, 4)


def round_record(run: Run, number: int, batch_size: int | None = None) -> dict:
    """Design the next batch and freeze it as a stored round.

    Everything written here is in the scientist's own units, so the sign flip for a
    minimised goal never leaves this module. The posterior over the whole pool is
    kept with the round because the heatmap has to show what the model believed
    *then*; re-deriving it later from a better-informed model would quietly rewrite
    the history the audit trail exists to preserve.
    """
    from .webdata import MAX_SURFACE_POOL

    s = run.campaign.propose(batch_size)
    mu, sd = s.predicted()
    keep_surface = s.mu is not None and len(run.space) <= MAX_SURFACE_POOL
    return {
        "number": int(number),
        "reason": s.reason,
        "timestamp": pd.Timestamp.now().isoformat(timespec="seconds"),
        "conditions": [int(i) for i in s.idx],
        "predicted": [_num(v, run.goal.sign) for v in mu],
        "predictedSd": [_num(v) for v in sd],
        "results": None,
        "mu": [_num(v, run.goal.sign) for v in s.mu] if keep_surface else None,
        "sd": [_num(v) for v in s.sd] if keep_surface else None,
    }


def rebuild(state: dict) -> Run:
    """Replay a stored run's entered results back into a live campaign.

    Only entered rounds are replayed. A pending round is a plan, not an experiment,
    so it stays out of the observed set and spends no budget.
    """
    run = load_run(state["spec"], None)
    run.spread = state.get("spread")  # the pasted replicates are averaged into round 1
    for stored in state["rounds"]:
        results = stored.get("results")
        if results is None:
            continue
        idx = np.asarray([int(i) for i in stored["conditions"]], dtype=int)
        if len(results) != len(idx):
            raise ValueError(
                f"round {stored.get('number')} has {len(results)} results for {len(idx)} conditions"
            )
        run.campaign.oracle.enter(
            {int(i): run.goal.sign * float(v) for i, v in zip(idx, results)}
        )
        rnd = run.campaign.observe(Suggestion(idx, reason=stored.get("reason", "")))
        # The predictions as they were made, not as the model would make them now.
        rnd.predicted_mu = np.array(
            [np.nan if v is None else run.goal.sign * float(v) for v in stored["predicted"]]
        )
        rnd.predicted_sd = np.array(
            [np.nan if v is None else float(v) for v in stored["predictedSd"]]
        )
        if stored.get("timestamp"):
            rnd.timestamp = pd.Timestamp(stored["timestamp"])
    return run
