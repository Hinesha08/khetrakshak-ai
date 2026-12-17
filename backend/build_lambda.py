"""Package the KhetRakshak AI backend for AWS Lambda using only the stdlib.

Builds ``dist/frost_plan_lambda.zip`` containing:
- ``frost_plan/`` Python modules (no tests, no ``__pycache__``)
- ``data/crop_thresholds.json``
"""

from __future__ import annotations

import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_PACKAGE_DIR = REPO_ROOT / "backend" / "frost_plan"
THRESHOLDS_FILE = REPO_ROOT / "data" / "crop_thresholds.json"
DEFAULT_ZIP_PATH = REPO_ROOT / "dist" / "frost_plan_lambda.zip"


def build_lambda_zip(output_path: Path = DEFAULT_ZIP_PATH) -> tuple[Path, list[str]]:
    """Create the Lambda deployment zip and return ``(zip_path, archive_names)``."""
    if not BACKEND_PACKAGE_DIR.is_dir():
        raise FileNotFoundError(f"Package directory not found: {BACKEND_PACKAGE_DIR}")
    if not THRESHOLDS_FILE.is_file():
        raise FileNotFoundError(f"Thresholds file not found: {THRESHOLDS_FILE}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    packed_files: list[str] = []

    with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(BACKEND_PACKAGE_DIR.rglob("*.py")):
            if "__pycache__" in file_path.parts:
                continue
            arcname = (Path("frost_plan") / file_path.relative_to(BACKEND_PACKAGE_DIR)).as_posix()
            zf.write(file_path, arcname)
            packed_files.append(arcname)

        data_arcname = "data/crop_thresholds.json"
        zf.write(THRESHOLDS_FILE, data_arcname)
        packed_files.append(data_arcname)

    return output_path, packed_files


def main() -> None:
    zip_path, packed = build_lambda_zip()
    size_kb = zip_path.stat().st_size / 1024.0
    print(f"Built {zip_path} ({size_kb:.1f} KB)")
    for name in packed:
        print(f"  + {name}")


if __name__ == "__main__":
    main()
