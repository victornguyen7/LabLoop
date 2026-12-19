"""Dataset replay: published HTE experiments, revealed one at a time.

Both tables come from github.com/rxn4chemistry/rxn_yields, which republishes the
supplementary data of two *Science* papers as machine-readable files:

  Buchwald-Hartwig  Ahneman, Estrada, Lin, Dreher & Doyle, Science 360, 186 (2018)
                    3,955 C-N couplings: 4 ligands x 3 bases x 22 additives
                    x 15 aryl halides, near-full factorial.
  Suzuki-Miyaura    Perera, Williams, Stevens et al., Science 359, 429 (2018)
                    5,760 flow couplings: 12 ligands x 8 bases x 4 solvents
                    x reactant pairs.

The loaders return a tidy condition table with the outcome column still attached;
``campaign_inputs`` is what splits it into a sealed oracle and a condition space the
model may see. Only ``Oracle.run()`` ever touches the outcome.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import pandas as pd

from ..oracle import AssayOracle, DatasetOracle
from ..space import ConditionSpace
from .fetch import raw_dir

# -- readable names for the Buchwald-Hartwig SMILES -------------------------
# The source file stores every factor as a SMILES string, which is unusable on a
# bench plan. These are the four Buchwald ligands, three amine bases and fifteen
# aryl halides of the Dreher-Doyle screen.
BH_LIGANDS = {
    "CC(C)C(C=C(C(C)C)C=C1C(C)C)=C1C2=C(P(C(C)(C)C)C(C)(C)C)C(OC)=CC=C2OC": "t-BuBrettPhos",
    "CC(C)C(C=C(C(C)C)C=C1C(C)C)=C1C2=C(P(C(C)(C)C)C(C)(C)C)C=CC=C2": "t-BuXPhos",
    "CC(C)C(C=C(C(C)C)C=C1C(C)C)=C1C2=C(P(C3CCCCC3)C4CCCCC4)C=CC=C2": "XPhos",
    "CC(C)C(C=C(C(C)C)C=C1C(C)C)=C1C2=C(P([C@@]3(C[C@@H]4C5)C[C@H](C4)C[C@H]5C3)"
    "[C@]6(C7)C[C@@H](C[C@@H]7C8)C[C@@H]8C6)C(OC)=CC=C2OC": "AdBrettPhos",
}

BH_BASES = {
    "CC(C)(C)/N=C(N(C)C)/N(C)C": "BTMG",
    "CN(C)P(N(C)C)(N(C)C)=NP(N(C)C)(N(C)C)=NCC": "P2Et",
    "CN1CCCN2C1=NCCC2": "MTBD",
}

BH_ARYL_HALIDES = {
    "ClC1=CC=C(C(F)(F)F)C=C1": "4-CF3-phenyl chloride",
    "BrC1=CC=C(C(F)(F)F)C=C1": "4-CF3-phenyl bromide",
    "IC1=CC=C(C(F)(F)F)C=C1": "4-CF3-phenyl iodide",
    "ClC1=CC=C(CC)C=C1": "4-Et-phenyl chloride",
    "BrC1=CC=C(CC)C=C1": "4-Et-phenyl bromide",
    "IC1=CC=C(CC)C=C1": "4-Et-phenyl iodide",
    "ClC1=CC=C(OC)C=C1": "4-OMe-phenyl chloride",
    "BrC1=CC=C(OC)C=C1": "4-OMe-phenyl bromide",
    "IC1=CC=C(OC)C=C1": "4-OMe-phenyl iodide",
    "ClC1=CN=CC=C1": "3-chloropyridine",
    "BrC1=CN=CC=C1": "3-bromopyridine",
    "IC1=CN=CC=C1": "3-iodopyridine",
    "ClC1=NC=CC=C1": "2-chloropyridine",
    "BrC1=NC=CC=C1": "2-bromopyridine",
    "IC1=NC=CC=C1": "2-iodopyridine",
}


def _label(series: pd.Series, mapping: dict[str, str], prefix: str) -> pd.Series:
    """Readable label per SMILES; anything unmapped gets a stable numbered label.

    The additives are 22 substituted isoxazoles. Rather than guess at their IUPAC
    names we number them in a fixed order and keep the SMILES column alongside, so
    the record stays traceable to the source file.
    """
    vals = series.astype(str)
    unknown = sorted(set(vals) - set(mapping))
    full = dict(mapping)
    full.update({s: f"{prefix}{i + 1:02d}" for i, s in enumerate(unknown)})
    return vals.map(full)


def load_buchwald_hartwig(path: str | Path | None = None, sheet: str = "FullCV_01") -> pd.DataFrame:
    """The Dreher-Doyle C-N coupling screen: 3,955 reactions.

    Every sheet of the source workbook holds the same 3,955 reactions in a different
    cross-validation order, so which sheet is read does not matter.
    """
    path = Path(path) if path else raw_dir() / "Dreher_and_Doyle_input_data.xlsx"
    if not path.exists():
        raise FileNotFoundError(f"{path} missing -- run `uv run labloop-fetch-data` first")
    raw = pd.read_excel(path, sheet_name=sheet)

    df = pd.DataFrame(
        {
            "ligand": _label(raw["Ligand"], BH_LIGANDS, "ligand_"),
            "base": _label(raw["Base"], BH_BASES, "base_"),
            "aryl_halide": _label(raw["Aryl halide"], BH_ARYL_HALIDES, "halide_"),
            "additive": _label(raw["Additive"], {}, "additive_"),
            "yield": raw["Output"].astype(float),
            "ligand_smiles": raw["Ligand"],
            "base_smiles": raw["Base"],
            "aryl_halide_smiles": raw["Aryl halide"],
            "additive_smiles": raw["Additive"],
        }
    )
    return df.sort_values(["aryl_halide", "ligand", "base", "additive"]).reset_index(drop=True)


def load_suzuki_miyaura(path: str | Path | None = None) -> pd.DataFrame:
    """The Pfizer Suzuki-Miyaura flow screen: 5,760 reactions.

    A missing ligand or base in the source file is a genuine control well, not a gap,
    so it is labelled "None" rather than dropped.
    """
    path = Path(path) if path else raw_dir() / "aap9112_Data_File_S1.xlsx"
    if not path.exists():
        raise FileNotFoundError(f"{path} missing -- run `uv run labloop-fetch-data` first")
    raw = pd.read_excel(path, sheet_name="Sheet1")

    def clean(col: str) -> pd.Series:
        # Fill before the cast, not after. pandas 3 changed ``astype(str)`` to keep
        # NaN as missing rather than rendering it the string "nan", so the old
        # replace({"nan": "None"}) silently stopped labelling the control wells.
        s = raw[col]
        return s.where(s.notna(), "None").astype(str).str.strip().replace({"nan": "None"})

    df = pd.DataFrame(
        {
            "electrophile": clean("Reactant_1_Short_Hand"),
            "nucleophile": clean("Reactant_2_Name"),
            "ligand": clean("Ligand_Short_Hand"),
            "base": clean("Reagent_1_Short_Hand"),
            "solvent": clean("Solvent_1_Short_Hand"),
            "yield": raw["Product_Yield_PCT_Area_UV"].astype(float),
            "reaction_no": raw["Reaction_No"].astype(int),
        }
    )
    # "2a, Boronic Acid" -> "2a Boronic Acid": commas break CSV readability downstream.
    for c in ("electrophile", "nucleophile"):
        df[c] = df[c].str.replace(",", "", regex=False).str.replace(r"\s+", " ", regex=True)
    return df.sort_values("reaction_no").reset_index(drop=True)


DATASETS = {
    "buchwald_hartwig": {
        "load": load_buchwald_hartwig,
        "variables": ["aryl_halide", "ligand", "base", "additive"],
        "objective": "yield",
        "title": "Dreher-Doyle Buchwald-Hartwig C-N coupling",
    },
    "suzuki_miyaura": {
        "load": load_suzuki_miyaura,
        "variables": ["electrophile", "nucleophile", "ligand", "base", "solvent"],
        "objective": "yield",
        "title": "Pfizer Suzuki-Miyaura coupling",
    },
}


@lru_cache(maxsize=4)
def _load_cached(name: str) -> pd.DataFrame:
    """Read a source workbook once per process.

    A 20-seed sweep calls ``campaign_inputs`` sixty times; re-parsing the same
    spreadsheet sixty times is the slowest thing in the benchmark. Every consumer
    below slices or drops columns, which copies, so the cached frame is never
    mutated in place.
    """
    return DATASETS[name]["load"]()


def campaign_inputs(
    name: str = "buchwald_hartwig",
    subset: dict[str, object] | None = None,
    noise: float = 0.0,
    seed: int | None = None,
    objective: str = "yield",
) -> tuple[ConditionSpace, DatasetOracle | AssayOracle]:
    """Split a dataset into a condition space the model sees and a sealed oracle.

    This is where the no-leakage rule is enforced: the outcome column goes into the
    oracle and is dropped from the table the model is handed.

    ``subset`` fixes variables to one level, e.g. ``{"aryl_halide": "2-iodopyridine"}``,
    which narrows a 3,955-condition screen to a demo-sized slice.

    ``objective="zprime"`` swaps the published yield column for a simulated assay
    readout over the same condition space, because these tables measure each
    condition exactly once and Z-prime needs control replicates. ``noise`` is
    ignored there: the replicate draw is the measurement model.
    """
    if name not in DATASETS:
        raise KeyError(f"unknown dataset {name!r}; have {sorted(DATASETS)}")
    spec = DATASETS[name]
    df = _load_cached(name)

    if subset:
        for col, val in subset.items():
            df = df[df[col] == val]
        df = df.reset_index(drop=True)
        if df.empty:
            raise ValueError(f"subset {subset} selects no conditions")

    variables = [v for v in spec["variables"] if df[v].nunique() > 1]
    y = df[spec["objective"]].to_numpy(dtype=float)
    conditions = df.drop(columns=[spec["objective"]])

    space = ConditionSpace.from_table(conditions, variables)
    if objective == "zprime":
        return space, AssayOracle(space.X, seed=seed)
    if objective != spec["objective"]:
        raise KeyError(f"unknown objective {objective!r}; have 'yield' or 'zprime'")
    return space, DatasetOracle(y, noise=noise, seed=seed)
