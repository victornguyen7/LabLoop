"""Write tidy CSVs to data/processed, so the raw workbooks are read once."""

from __future__ import annotations

from pathlib import Path

from .fetch import raw_dir
from .rxn_yields import DATASETS


def processed_dir() -> Path:
    return raw_dir().parents[1] / "processed"


def main() -> None:
    out = processed_dir()
    out.mkdir(parents=True, exist_ok=True)
    for name, spec in DATASETS.items():
        df = spec["load"]()
        dest = out / f"{name}.csv"
        df.to_csv(dest, index=False)
        obj = spec["objective"]
        print(
            f"{name:18s} {len(df):5d} conditions  "
            f"{obj} {df[obj].min():.1f}-{df[obj].max():.1f}  -> {dest.name}"
        )


if __name__ == "__main__":
    main()
