"""Build the demo runs that make the History page show four different fields.

LabLoop never sees a discipline -- it sees variables, a pool, and a number to move.
That is easy to say and hard to believe from a screenshot of one coupling reaction,
so this seeds three runs from three other fields and writes them where the
published site can load them.

The measurements are generated from hidden response surfaces defined here, standing
in for instruments we do not have. Everything else -- the batches, the predictions,
the uncertainties -- is the real model, fitted round by round on those numbers.

    uv run python scripts/seed_demo_runs.py

The site loads this file itself on a browser's first visit (lib/api.ts), so there
is nothing to paste into a console. A browser that already has runs -- or that has
been seeded once and had them deleted -- is left alone.
"""

from __future__ import annotations

import json
import math
import random
import tempfile
import warnings
from pathlib import Path

from sklearn.exceptions import ConvergenceWarning

from labloop import server

warnings.filterwarnings("ignore", category=ConvergenceWarning)

OUT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "demo-runs.json"


def bell(x: float, centre: float, width: float) -> float:
    return math.exp(-(((float(x) - centre) / width) ** 2))


# -- three labs that are not a chemistry bench ------------------------------
CHO = {
    "title": "CHO fed-batch — mAb titre",
    "description": (
        "CHO-K1 fed-batch, 14-day shake flask, 30 mL working volume. "
        "Harvest titre by Protein A HPLC."
    ),
    "objective": {"name": "titre", "unit": " mg/L", "direction": "maximise", "target": 3000},
    "batch_size": 8,
    "variables": [
        {"name": "temp_C", "kind": "continuous", "low": 31, "high": 37, "steps": 7},
        {"name": "feed_pct", "kind": "continuous", "low": 2, "high": 10, "steps": 5},
        {"name": "glutamine_mM", "kind": "continuous", "low": 0, "high": 8, "steps": 5},
        {"name": "basal_medium", "kind": "categorical",
         "levels": ["CD-CHO", "BalanCD", "ActiPro"]},
    ],
}


def cho_truth(c: dict) -> float:
    medium = {"CD-CHO": 0.80, "BalanCD": 0.90, "ActiPro": 1.00}[c["basal_medium"]]
    return (
        3800.0
        * bell(c["temp_C"], 33.0, 2.5)
        * bell(c["feed_pct"], 7.0, 3.0)
        * bell(c["glutamine_mM"], 4.0, 3.0)
        * medium
    )


QPCR = {
    "title": "qPCR assay — amplification efficiency",
    "description": (
        "SYBR Green duplex, 20 uL reactions, 40 cycles. Efficiency from the "
        "standard curve slope across a 5-log template dilution."
    ),
    "objective": {"name": "efficiency", "unit": "%", "direction": "maximise", "target": 100},
    "batch_size": 8,
    "variables": [
        {"name": "anneal_C", "kind": "continuous", "low": 55, "high": 68, "steps": 7},
        {"name": "primer_nM", "kind": "continuous", "low": 100, "high": 900, "steps": 5},
        {"name": "MgCl2_mM", "kind": "continuous", "low": 1.5, "high": 5.0, "steps": 5},
        {"name": "polymerase", "kind": "categorical",
         "levels": ["Taq", "hot-start Taq", "high-fidelity"]},
    ],
}


def qpcr_truth(c: dict) -> float:
    enzyme = {"Taq": 0.90, "hot-start Taq": 1.00, "high-fidelity": 0.95}[c["polymerase"]]
    return (
        108.0
        * bell(c["anneal_C"], 61.0, 4.0)
        * bell(c["primer_nM"], 500.0, 320.0)
        * bell(c["MgCl2_mM"], 3.0, 1.4)
        * enzyme
    )


PEROVSKITE = {
    "title": "Perovskite film — power conversion efficiency",
    "description": (
        "Spin-coated triple-cation perovskite on FTO/TiO2, 0.1 cm2 cells. "
        "PCE from a reverse J-V sweep under AM1.5G."
    ),
    "objective": {"name": "PCE", "unit": "%", "direction": "maximise", "target": 20},
    "batch_size": 8,
    "variables": [
        {"name": "anneal_C", "kind": "continuous", "low": 90, "high": 160, "steps": 7},
        {"name": "anneal_min", "kind": "continuous", "low": 5, "high": 45, "steps": 5},
        {"name": "antisolvent", "kind": "categorical",
         "levels": ["chlorobenzene", "diethyl ether", "toluene"]},
        {"name": "additive", "kind": "categorical", "levels": ["none", "MACl", "CsI"]},
    ],
}


def perovskite_truth(c: dict) -> float:
    solvent = {"chlorobenzene": 1.00, "diethyl ether": 0.92, "toluene": 0.84}[c["antisolvent"]]
    additive = {"none": 0.85, "MACl": 1.00, "CsI": 0.94}[c["additive"]]
    return (
        22.5
        * bell(c["anneal_C"], 125.0, 22.0)
        * bell(c["anneal_min"], 25.0, 16.0)
        * solvent
        * additive
    )


def play(spec: dict, truth, rounds: int, noise: float, seed: int) -> None:
    """Run a campaign the way a scientist would: propose, measure, file, repeat."""
    rng = random.Random(seed)
    run = server.create({"spec": spec})
    for _ in range(rounds):
        pending = next((r for r in run["rounds"] if not r["entered"]), None)
        if pending is None:
            return
        results = [
            round(max(0.0, truth(p["condition"]) + rng.gauss(0, noise)), 1)
            for p in pending["picks"]
        ]
        run = server.enter_results(run["id"], {"number": pending["number"], "results": results})
    print(
        f"  {run['title']:<48} {run['experimentsUsed']:>3} experiments  "
        f"best {run['best']['value']:>8.1f}{spec['objective']['unit']}  "
        f"target {'met' if run['goalReached'] else 'not met'}"
    )


FDM = {
    "title": "FDM 3D print — part warp",
    "description": (
        "200 x 20 mm flat bar, 0.4 mm nozzle, enclosed chamber. Warp measured as "
        "corner lift off the bed with feeler gauges after cooling."
    ),
    # The only minimising run here: less warp is better. The loop maximises
    # internally and flips the sign at both ends, so every number a human sees --
    # the plate, the curve, the report -- is still millimetres of warp.
    "objective": {"name": "warp", "unit": " mm", "direction": "minimise", "target": 0.2},
    "batch_size": 8,
    "variables": [
        {"name": "bed_temp_C", "kind": "continuous", "low": 50, "high": 110, "steps": 7},
        {"name": "nozzle_temp_C", "kind": "continuous", "low": 200, "high": 260, "steps": 5},
        {"name": "print_speed_mms", "kind": "continuous", "low": 20, "high": 80, "steps": 5},
        {"name": "material", "kind": "categorical", "levels": ["PLA", "PETG", "ABS"]},
    ],
}


def fdm_truth(c: dict) -> float:
    """Warp in mm. ABS lifts worst; a hot bed and a slow print hold a part down."""
    base = {"PLA": 0.35, "PETG": 0.60, "ABS": 1.20}[c["material"]]
    quality = (
        bell(c["bed_temp_C"], 105.0, 30.0)
        * bell(c["nozzle_temp_C"], 240.0, 35.0)
        * bell(c["print_speed_mms"], 25.0, 50.0)
    )
    return base * (0.25 + 1.75 * (1.0 - quality))


GRASP = {
    "title": "Robot pick-and-place — grasp success",
    "description": (
        "6-axis arm, parallel gripper, bin of 40 mm injection-moulded parts. "
        "Success rate over 50 picks per condition, scored by the load cell."
    ),
    "objective": {"name": "success", "unit": "%", "direction": "maximise", "target": 90},
    "batch_size": 8,
    "variables": [
        {"name": "approach_mms", "kind": "continuous", "low": 20, "high": 200, "steps": 7},
        {"name": "grip_force_N", "kind": "continuous", "low": 5, "high": 40, "steps": 5},
        {"name": "approach_deg", "kind": "continuous", "low": 0, "high": 40, "steps": 5},
        {"name": "gripper_pad", "kind": "categorical",
         "levels": ["silicone", "foam", "rigid"]},
    ],
}


def grasp_truth(c: dict) -> float:
    """Too little force drops the part, too much deflects it off the pick point."""
    pad = {"silicone": 1.00, "foam": 0.97, "rigid": 0.92}[c["gripper_pad"]]
    return (
        98.0
        * bell(c["approach_mms"], 50.0, 85.0)
        * bell(c["grip_force_N"], 22.5, 16.0)
        * bell(c["approach_deg"], 10.0, 24.0)
        * pad
    )


def main() -> None:
    store = Path(tempfile.mkdtemp())
    server.runs_dir = lambda: store

    print("seeding demo runs:")
    play(FDM, fdm_truth, rounds=3, noise=0.04, seed=19)
    play(GRASP, grasp_truth, rounds=4, noise=2.5, seed=6)
    play(PEROVSKITE, perovskite_truth, rounds=3, noise=0.6, seed=11)
    play(QPCR, qpcr_truth, rounds=5, noise=2.0, seed=7)
    play(CHO, cho_truth, rounds=4, noise=60.0, seed=3)

    payload = {p.stem: p.read_text() for p in sorted(store.glob("*.json"))}
    OUT.write_text(json.dumps(payload))
    print(f"\nwrote {OUT}  ({OUT.stat().st_size / 1024:.0f} KB, {len(payload)} runs)")


if __name__ == "__main__":
    main()
