"""LabLoop -- a decision layer that proposes which experiments to run next."""

from .acquisition import diverse_topk, expected_improvement, seed_design
from .benchmark import Sweep, run_campaign, sweep
from .benchplan import bench_plan, printable, to_csv
from .campaign import Campaign, Round
from .oracle import DatasetOracle, ManualOracle, Oracle, SimulatorOracle
from .policies import Suggestion, suggest
from .space import ConditionSpace, Variable
from .surrogate import fit_gp, predict

__version__ = "0.1.0"

__all__ = [
    "Campaign",
    "Sweep",
    "ConditionSpace",
    "DatasetOracle",
    "ManualOracle",
    "Oracle",
    "Round",
    "SimulatorOracle",
    "Suggestion",
    "Variable",
    "bench_plan",
    "diverse_topk",
    "expected_improvement",
    "fit_gp",
    "predict",
    "printable",
    "run_campaign",
    "seed_design",
    "suggest",
    "sweep",
    "to_csv",
]
