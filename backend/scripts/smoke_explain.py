"""Local smoke check for Bedrock frost-risk explanations.

Uses the standard boto3 credential chain (for example `AWS_PROFILE` or
`aws configure` on your laptop) and never reads or stores hardcoded keys.
If `BEDROCK_MODEL_ID` is not set, it prints the safe template fallback
(`ai: False`) and exits normally.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.explain import clear_explanation_cache, explain_frost_risk  # noqa: E402


def main() -> None:
    clear_explanation_cache()

    sample_red_result = {
        "status": "red",
        "severe": False,
        "min_temp_c": -1.8,
        "danger_hours": [
            {"time": "2026-12-18T03:00:00+05:30", "temp_c": -1.2},
            {"time": "2026-12-18T04:00:00+05:30", "temp_c": -1.8},
            {"time": "2026-12-18T05:00:00+05:30", "temp_c": -1.5},
        ],
        "threshold_c": -1.1,
        "stage_name": "Flowering",
        "crop_name": "Wheat",
        "forecast_fetched_at": "2026-12-17T18:00:00+05:30",
        "reasons": [
            "Minimum forecast temperature is -1.8°C.",
            "Temperature stays at or below -1.1°C for 3 hours in a row (2 hours required).",
        ],
        "missing_data_message": None,
    }

    model_id = os.environ.get("BEDROCK_MODEL_ID", "").strip()
    region = os.environ.get("AWS_REGION", "").strip() or "ap-south-1"
    language = os.environ.get("EXPLAIN_LANG", "en").strip() or "en"

    print(f"BEDROCK_MODEL_ID: {model_id or '(not set -> using template fallback)'}")
    print(f"AWS_REGION:       {region}")
    print(f"Language:         {language}")

    explanation = explain_frost_risk(
        sample_red_result,
        language=language,
        location="Ludhiana",
    )

    print("\nExplanation result:")
    print(json.dumps(explanation, indent=2, ensure_ascii=False))
    print(f"\nai: {explanation['ai']}")


if __name__ == "__main__":
    main()
