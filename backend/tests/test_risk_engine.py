"""Unit tests for the KhetRakshak AI frost risk engine."""

from __future__ import annotations

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Allow running tests directly from repo root without requiring PYTHONPATH=backend.
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.risk_engine import assess_frost_risk  # noqa: E402


NOW = datetime(2026, 12, 17, 18, 0, tzinfo=timezone.utc)
FRESH_FETCH = NOW - timedelta(hours=1)


def _hourly_readings(temps: list[float]) -> list[dict[str, object]]:
    """Build hourly forecast readings starting at 22:00 UTC."""
    base = datetime(2026, 12, 17, 22, 0, tzinfo=timezone.utc)
    return [
        {"time": (base + timedelta(hours=i)).isoformat(), "temp_c": temp}
        for i, temp in enumerate(temps)
    ]


class TestWheatRiskEngine(unittest.TestCase):
    """Tests covering wheat frost risk assessment and Grey fallback rules."""

    def test_01_wheat_flowering_below_threshold_for_3_hours_is_red(self) -> None:
        forecast = _hourly_readings([3.0, -1.5, -1.5, -1.5, 2.0])
        result = assess_frost_risk("wheat", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertEqual(result["min_temp_c"], -1.5)
        self.assertEqual(result["threshold_c"], -1.1)
        self.assertEqual(len(result["danger_hours"]), 3)
        self.assertEqual(result["crop_name"], "Wheat")
        self.assertEqual(result["stage_name"], "Flowering")
        self.assertTrue(len(result["sources"]) > 0)
        self.assertIsNone(result["missing_data_message"])

    def test_02_wheat_flowering_below_threshold_for_1_hour_is_yellow(self) -> None:
        forecast = _hourly_readings([4.0, -1.5, 3.0, 4.0])
        result = assess_frost_risk("wheat", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")
        self.assertEqual(result["min_temp_c"], -1.5)
        self.assertEqual(len(result["danger_hours"]), 1)
        self.assertIsNone(result["missing_data_message"])

    def test_03_wheat_flowering_within_2c_margin_is_yellow(self) -> None:
        # Flowering threshold is -1.1 C; +2 C margin reaches up to 0.9 C.
        forecast = _hourly_readings([3.0, 1.5, 0.5, 2.0])
        result = assess_frost_risk("wheat", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")
        self.assertEqual(result["min_temp_c"], 0.5)
        self.assertEqual(result["danger_hours"], [])
        self.assertIsNone(result["missing_data_message"])

    def test_04_wheat_flowering_min_5c_is_green(self) -> None:
        forecast = _hourly_readings([8.0, 6.0, 5.0, 7.0])
        result = assess_frost_risk("wheat", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "green")
        self.assertEqual(result["min_temp_c"], 5.0)
        self.assertEqual(result["danger_hours"], [])
        self.assertIsNone(result["missing_data_message"])

    def test_05_same_night_differs_by_stage_tillering_green_flowering_red(self) -> None:
        forecast = _hourly_readings([2.0, -1.5, -1.5, -1.5, 1.0])

        tillering = assess_frost_risk(
            "wheat", "tillering", forecast, FRESH_FETCH, now=NOW
        )
        flowering = assess_frost_risk(
            "wheat", "flowering", forecast, FRESH_FETCH, now=NOW
        )

        self.assertEqual(tillering["status"], "green")
        self.assertEqual(tillering["threshold_c"], -11.1)
        self.assertEqual(flowering["status"], "red")
        self.assertEqual(flowering["threshold_c"], -1.1)

    def test_06_exact_threshold_temperature_counts_as_at_or_below(self) -> None:
        # Exact -1.1 C for 2 consecutive hours should trigger RED.
        forecast_red = _hourly_readings([2.0, -1.1, -1.1, 2.0])
        red_result = assess_frost_risk(
            "wheat", "flowering", forecast_red, FRESH_FETCH, now=NOW
        )
        self.assertEqual(red_result["status"], "red")
        self.assertEqual(len(red_result["danger_hours"]), 2)

        # Exact -1.1 C for 1 hour should trigger YELLOW (danger hour recorded).
        forecast_yellow = _hourly_readings([2.0, -1.1, 2.0])
        yellow_result = assess_frost_risk(
            "wheat", "flowering", forecast_yellow, FRESH_FETCH, now=NOW
        )
        self.assertEqual(yellow_result["status"], "yellow")
        self.assertEqual(len(yellow_result["danger_hours"]), 1)

    def test_07_missing_stage_is_grey(self) -> None:
        forecast = _hourly_readings([5.0, 4.0])
        result = assess_frost_risk("wheat", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("stage", result["missing_data_message"].lower())

    def test_08_unknown_crop_is_grey(self) -> None:
        forecast = _hourly_readings([5.0, 4.0])
        result = assess_frost_risk("dragonfruit", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("dragonfruit", result["missing_data_message"].lower())

    def test_09_empty_forecast_is_grey(self) -> None:
        result = assess_frost_risk("wheat", "flowering", [], FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("forecast", result["missing_data_message"].lower())

    def test_10_forecast_older_than_12_hours_is_grey(self) -> None:
        stale_fetch = NOW - timedelta(hours=12, minutes=1)
        forecast = _hourly_readings([-2.0, -2.0, -2.0])
        result = assess_frost_risk("wheat", "flowering", forecast, stale_fetch, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("12 hours", result["missing_data_message"].lower())

    def test_non_consecutive_danger_hours_are_yellow(self) -> None:
        forecast = _hourly_readings([-1.5, 2.0, -1.5])
        result = assess_frost_risk("wheat", "flowering", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")
        self.assertEqual(len(result["danger_hours"]), 2)

    def test_other_crops_return_grey_not_enough_validated_data(self) -> None:
        forecast = _hourly_readings([-2.0, -2.0])
        for crop_id in ("apple", "potato", "tomato"):
            result = assess_frost_risk(crop_id, "bloom", forecast, FRESH_FETCH, now=NOW)
            self.assertEqual(result["status"], "grey")
            self.assertEqual(
                result["missing_data_message"], "not enough validated data yet"
            )

    def test_invalid_stage_for_wheat_is_grey(self) -> None:
        forecast = _hourly_readings([5.0, 4.0])
        result = assess_frost_risk("wheat", "podding", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIn("podding", result["missing_data_message"].lower())


if __name__ == "__main__":
    unittest.main()
