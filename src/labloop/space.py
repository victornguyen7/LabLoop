"""The condition space: what a scientist *could* run.

Knowing which conditions exist is fair -- a chemist knows their reagent shelf.
Knowing their outcomes is not. Nothing in this module touches an outcome column.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd


def labels(series: pd.Series) -> pd.Series:
    """A categorical column as plain strings, missing values made explicit.

    Used for both level discovery and encoding, so the two can never disagree.
    A missing level is labelled rather than dropped: in an HTE table "no ligand"
    is a real control well, not an absent measurement.
    """
    return series.where(series.notna(), "None").astype(str)


@dataclass
class Variable:
    """One knob a scientist can turn."""

    name: str
    kind: str  # "continuous" | "categorical"
    low: float | None = None
    high: float | None = None
    levels: list = field(default_factory=list)
    unit: str = ""

    def __post_init__(self) -> None:
        if self.kind not in ("continuous", "categorical"):
            raise ValueError(f"unknown variable kind: {self.kind!r}")
        if self.kind == "continuous" and (self.low is None or self.high is None):
            raise ValueError(f"continuous variable {self.name!r} needs low and high")
        if self.kind == "categorical" and not self.levels:
            raise ValueError(f"categorical variable {self.name!r} needs levels")

    @property
    def n_features(self) -> int:
        return 1 if self.kind == "continuous" else len(self.levels)


class ConditionSpace:
    """A pool of candidate conditions plus its numeric feature matrix.

    Continuous variables are min-max scaled to [0, 1]; categorical variables are
    one-hot encoded. That keeps every feature on a comparable scale, which is what
    the Matern kernel's single length scale assumes.
    """

    def __init__(self, variables: list[Variable], table: pd.DataFrame):
        missing = [v.name for v in variables if v.name not in table.columns]
        if missing:
            raise ValueError(f"table is missing variable columns: {missing}")
        self.variables = variables
        self.table = table.reset_index(drop=True)
        self.X, self.feature_names = self._featurise()

    @classmethod
    def from_table(
        cls, table: pd.DataFrame, variables: list[str], units: dict[str, str] | None = None
    ) -> ConditionSpace:
        """Infer variable kinds from the dtypes of a condition table."""
        units = units or {}
        vs: list[Variable] = []
        for name in variables:
            col = table[name]
            if pd.api.types.is_numeric_dtype(col):
                vs.append(
                    Variable(
                        name,
                        "continuous",
                        low=float(col.min()),
                        high=float(col.max()),
                        unit=units.get(name, ""),
                    )
                )
            else:
                vs.append(
                    Variable(
                        name,
                        "categorical",
                        levels=sorted(labels(col).unique().tolist()),
                        unit=units.get(name, ""),
                    )
                )
        return cls(vs, table)

    def _featurise(self) -> tuple[np.ndarray, list[str]]:
        cols: list[np.ndarray] = []
        names: list[str] = []
        for v in self.variables:
            series = self.table[v.name]
            if v.kind == "continuous":
                lo, hi = float(v.low), float(v.high)
                span = hi - lo if hi > lo else 1.0
                cols.append(((series.to_numpy(dtype=float) - lo) / span).reshape(-1, 1))
                names.append(v.name)
            else:
                vals = labels(series).to_numpy()
                onehot = np.zeros((len(vals), len(v.levels)))
                index = {str(lvl): i for i, lvl in enumerate(v.levels)}
                unknown = sorted(set(vals) - set(index))
                if unknown:
                    # An all-zero one-hot row is a condition the kernel cannot
                    # place. Fail loudly rather than quietly mis-encoding it.
                    raise ValueError(
                        f"variable {v.name!r} has values not in its levels: {unknown}"
                    )
                for row, val in enumerate(vals):
                    onehot[row, index[val]] = 1.0
                cols.append(onehot)
                names.extend(f"{v.name}={lvl}" for lvl in v.levels)
        return np.hstack(cols), names

    @property
    def span(self) -> np.ndarray:
        """Per-feature scale used by the diversity filter. Features are already
        in [0, 1], so this is ones -- kept explicit so it can be overridden."""
        return np.ones(self.X.shape[1])

    def __len__(self) -> int:
        return len(self.table)

    def describe(self, idx: int) -> dict:
        """A single condition as a plain dict, for bench plans and reports."""
        return {v.name: self.table.at[idx, v.name] for v in self.variables}

    def __repr__(self) -> str:
        return (
            f"ConditionSpace({len(self)} conditions, "
            f"{len(self.variables)} variables, {self.X.shape[1]} features)"
        )
