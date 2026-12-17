"""Run the KhetRakshak AI Lambda handler locally against Open-Meteo."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Allow running from repo root (`python backend/run_local.py`) or inside `backend/`.
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.handler import lambda_handler  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run KhetRakshak AI frost_plan handler locally."
    )
    parser.add_argument("--action", default="frost_plan", help="frost_plan or crops")
    parser.add_argument("--crop", default="wheat", help="Crop id (e.g. wheat, apple, potato)")
    parser.add_argument("--stage", default="flowering", help="Stage id (if crop uses stages)")
    parser.add_argument("--lat", type=float, default=18.52, help="Latitude (default: Pune 18.52)")
    parser.add_argument("--lon", type=float, default=73.86, help="Longitude (default: Pune 73.86)")
    parser.add_argument("--language", default="en", help="Language code: en, hi, or mr")
    args = parser.parse_args()

    payload = {
        "action": args.action,
        "crop": args.crop,
        "stage": args.stage,
        "latitude": args.lat,
        "longitude": args.lon,
        "language": args.language,
    }
    event = {"httpMethod": "POST", "body": json.dumps(payload)}
    response = lambda_handler(event, None)

    print(f"HTTP {response['statusCode']}")
    print(json.dumps(json.loads(response["body"]), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
