"""LabLoop -- a decision layer that proposes which experiments to run next."""

from .acquisition import diverse_topk, expected_improvement, seed_design
from .benchmark import Sweep, repeatability, run_campaign, sweep
from .benchplan import bench_plan, printable
from .campaign import Campaign, Round
from .intake import Goal, Run, candidate_pool, load_run
from .objectives import signal_to_background, zprime
from .oracle import (
    AssayOracle,
    DatasetOracle,
    ManualOracle,
    Oracle,
    SimulatorOracle,
)
from .policies import Suggestion, suggest
from .space import ConditionSpace, Variable
from .surrogate import fit_gp, predict

__version__ = "0.1.0"

__all__ = [
    "AssayOracle",
    "Campaign",
    "Sweep",
    "ConditionSpace",
    "DatasetOracle",
    "Goal",
    "ManualOracle",
    "Oracle",
    "Round",
    "Run",
    "SimulatorOracle",
    "Suggestion",
    "Variable",
    "bench_plan",
    "candidate_pool",
    "diverse_topk",
    "expected_improvement",
    "fit_gp",
    "load_run",
    "predict",
    "repeatability",
    "printable",
    "run_campaign",
    "seed_design",
    "signal_to_background",
    "suggest",
    "sweep",
    "zprime",
]
