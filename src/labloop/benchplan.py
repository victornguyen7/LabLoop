"""The bench plan: what makes this a lab tool rather than an optimiser demo.

A plan is executable, not a parameter list -- wells, predictions, and the controls
a real plate always carries, added automatically.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

ROWS = "ABCDEFGH"


def well_names(n: int, column: int = 1, rows: str = ROWS) -> list[str]:
    """Fill a plate column first, the way a multichannel pipette does."""
    names, col = [], column
    for k in range(n):
        r = k % len(rows)
        if k and r == 0:
            col += 1
        names.append(f"{rows[r]}{col}")
    return names


def bench_plan(
    campaign,
    round_number: int | None = None,
    column: int = 1,
    plate: int = 1,
    controls: bool = True,
    rnd=None,
    control_column: int = 12,
) -> pd.DataFrame:
    """The batch of conditions for one round, as a plate map.

    ``rnd`` plans a round object directly, which is how a batch that has not been
    run yet gets a plate map: see ``Campaign.pending_round``.
    """
    if rnd is None:
        if not campaign.rounds:
            raise RuntimeError("no rounds yet -- propose and observe first")
        rnd = campaign.rounds[(round_number or len(campaign.rounds)) - 1]
    r = rnd

    n = len(r.idx)
    # Controls get their own column, not the last two wells of this one. Taking two
    # rows out of the sample column makes a batch of 8 span two columns, and then
    # round 2 (A2-F2, A3, B3) and round 3 (A3-F3, ...) both claim A3 -- two different
    # conditions pipetted into one well. A batch of 8 is a plate column, which is the
    # whole reason batching exists here.
    wells = well_names(n, column=column, rows=ROWS)

    rows = []
    for k, i in enumerate(r.idx):
        rows.append(
            {
                "well": wells[k],
                "plate": plate,
                "round": r.number,
                "condition_index": int(i),
                **campaign.space.describe(int(i)),
                "predicted": r.predicted_mu[k],
                "predicted_sd": r.predicted_sd[k],
                "measured": None if r.measured is None else r.measured[k],
                "role": "sample",
            }
        )
    if controls:
        for well, kind, label in (
            (f"{ROWS[-2]}{control_column}", "neg", "negative control (blank)"),
            (f"{ROWS[-1]}{control_column}", "pos", "positive control (reference)"),
        ):
            rows.append(
                {
                    "well": well,
                    "plate": plate,
                    "round": r.number,
                    "condition_index": -1,
                    "predicted": np.nan,
                    "predicted_sd": np.nan,
                    "measured": None,
                    "role": kind,
                    "note": label,
                }
            )
    return pd.DataFrame(rows)


def printable(plan: pd.DataFrame, objective: str = "objective") -> str:
    """A plate map a human can carry to the bench."""
    meta = plan.iloc[0]
    skip = {"plate", "round", "condition_index", "predicted", "predicted_sd", "measured", "role", "note", "well"}
    var_cols = [c for c in plan.columns if c not in skip]
    stamp = pd.Timestamp.now().strftime("%H:%M, %b %d")

    samples_only = plan[plan["role"] == "sample"]
    cols = sorted({int(w[1:]) for w in samples_only["well"]})
    where = f"Column {cols[0]}" if len(cols) == 1 else f"Columns {cols[0]}-{cols[-1]}"
    head = f"ROUND {int(meta['round'])} — Plate {int(meta['plate'])}, {where}"
    lines = [f"{head:<38} Generated {stamp}", "─" * 62]
    header = f"{'Well':<6}" + "".join(f"{c:<16}" for c in var_cols) + f"{'Predicted':>14}"
    lines += [header, "─" * 62]

    samples = plan[plan["role"] == "sample"]
    for _, row in samples.iterrows():
        pred = (
            "" if pd.isna(row["predicted"]) else f"{row['predicted']:.2f} +/- {row['predicted_sd']:.2f}"
        )
        lines.append(
            f"{row['well']:<6}"
            + "".join(f"{str(row[c])[:15]:<16}" for c in var_cols)
            + f"{pred:>14}"
        )

    ctrls = plan[plan["role"] != "sample"]
    if len(ctrls):
        lines.append("")
        lines.append(
            "Controls: "
            + "   ".join(f"{row['well']} = {row.get('note', row['role'])}" for _, row in ctrls.iterrows())
        )
    lines.append(f"Objective: {objective}    Samples: {len(samples)}")
    return "\n".join(lines)
