"""Download the HTE source files. They are not committed to the repo."""

from __future__ import annotations

import urllib.request
from pathlib import Path

RAW_BASE = "https://raw.githubusercontent.com/rxn4chemistry/rxn_yields/master/data"

FILES = {
    "Dreher_and_Doyle_input_data.xlsx": f"{RAW_BASE}/Buchwald-Hartwig/Dreher_and_Doyle_input_data.xlsx",
    "aap9112_Data_File_S1.xlsx": f"{RAW_BASE}/Suzuki-Miyaura/aap9112_Data_File_S1.xlsx",
}


def raw_dir() -> Path:
    """data/raw/rxn_yields, relative to the repository root."""
    return Path(__file__).resolve().parents[3] / "data" / "raw" / "rxn_yields"


def fetch(force: bool = False) -> list[Path]:
    out = raw_dir()
    out.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, url in FILES.items():
        dest = out / name
        if dest.exists() and not force:
            print(f"have    {dest.name}")
        else:
            print(f"fetching {dest.name} ...")
            urllib.request.urlopen(url)  # noqa: S310 - fixed https URL
            urllib.request.urlretrieve(url, dest)  # noqa: S310
            print(f"saved   {dest} ({dest.stat().st_size / 1e6:.1f} MB)")
        paths.append(dest)
    return paths


def main() -> None:
    fetch()


if __name__ == "__main__":
    main()
