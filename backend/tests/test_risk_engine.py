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
        for crop_id in ("mango", "tomato"):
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


class TestAppleRiskEngine(unittest.TestCase):
    """Tests covering Apple bud-kill frost risk assessment."""

    def test_01_apple_bloom_minus_3c_for_1_hour_is_red(self) -> None:
        forecast = _hourly_readings([2.0, -3.0, 2.0])
        result = assess_frost_risk("apple", "bloom", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertFalse(result["severe"])
        self.assertEqual(result["min_temp_c"], -3.0)
        self.assertEqual(result["threshold_c"], -2.2)
        self.assertEqual(len(result["danger_hours"]), 1)
        self.assertEqual(result["crop_name"], "Apple")
        self.assertEqual(result["stage_name"], "Bloom")
        self.assertTrue(any("spring blossom" in r.lower() for r in result["reasons"]))
        self.assertIsNone(result["missing_data_message"])

    def test_02_apple_bloom_minus_4_5c_is_red_and_severe(self) -> None:
        forecast = _hourly_readings([1.0, -4.5, 0.0])
        result = assess_frost_risk("apple", "bloom", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertTrue(result["severe"])
        self.assertEqual(result["min_temp_c"], -4.5)
        self.assertTrue(any("severe" in r.lower() for r in result["reasons"]))
        self.assertTrue(any("spring blossom" in r.lower() for r in result["reasons"]))

    def test_03_apple_bloom_minus_1c_min_is_yellow(self) -> None:
        # Bloom kill10_c is -2.2 C; +2 C margin reaches up to -0.2 C.
        forecast = _hourly_readings([2.0, -1.0, 1.0])
        result = assess_frost_risk("apple", "bloom", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")
        self.assertFalse(result["severe"])
        self.assertEqual(result["min_temp_c"], -1.0)
        self.assertEqual(result["danger_hours"], [])
        self.assertTrue(any("spring blossom" in r.lower() for r in result["reasons"]))

    def test_04_apple_bloom_5c_is_green(self) -> None:
        forecast = _hourly_readings([7.0, 5.0, 6.0])
        result = assess_frost_risk("apple", "bloom", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "green")
        self.assertFalse(result["severe"])
        self.assertEqual(result["min_temp_c"], 5.0)
        self.assertEqual(result["danger_hours"], [])
        self.assertTrue(any("spring blossom" in r.lower() for r in result["reasons"]))

    def test_05_apple_same_night_minus_3c_silver_tip_green_bloom_red(self) -> None:
        forecast = _hourly_readings([1.0, -3.0, 1.0])

        silver_tip = assess_frost_risk(
            "apple", "silver_tip", forecast, FRESH_FETCH, now=NOW
        )
        bloom = assess_frost_risk("apple", "bloom", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(silver_tip["status"], "green")
        self.assertEqual(silver_tip["threshold_c"], -9.4)
        self.assertEqual(bloom["status"], "red")
        self.assertEqual(bloom["threshold_c"], -2.2)

    def test_06_apple_missing_stage_is_grey(self) -> None:
        forecast = _hourly_readings([5.0, 4.0])
        result = assess_frost_risk("apple", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertFalse(result["severe"])
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("stage", result["missing_data_message"].lower())


class TestPotatoRiskEngine(unittest.TestCase):
    """Tests covering Potato duration-rule frost risk assessment."""

    def test_07_potato_minus_0_5c_for_1_hour_is_red(self) -> None:
        forecast = _hourly_readings([3.0, -0.5, 2.0])
        result = assess_frost_risk("potato", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertEqual(result["min_temp_c"], -0.5)
        self.assertEqual(result["threshold_c"], 0.0)
        self.assertEqual(len(result["danger_hours"]), 1)
        self.assertEqual(result["crop_name"], "Potato")
        self.assertIsNone(result["missing_data_message"])

    def test_08_potato_0_5c_for_5_hours_in_a_row_is_red(self) -> None:
        forecast = _hourly_readings([3.0, 0.5, 0.5, 0.5, 0.5, 0.5, 2.0])
        result = assess_frost_risk("potato", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertEqual(result["min_temp_c"], 0.5)
        self.assertEqual(result["threshold_c"], 1.0)
        self.assertEqual(len(result["danger_hours"]), 5)
        self.assertIsNone(result["missing_data_message"])

    def test_09_potato_0_5c_for_2_hours_is_yellow(self) -> None:
        forecast = _hourly_readings([4.0, 0.5, 0.5, 3.0])
        result = assess_frost_risk("potato", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")
        self.assertEqual(result["min_temp_c"], 0.5)
        self.assertEqual(len(result["danger_hours"]), 2)
        self.assertIsNone(result["missing_data_message"])

    def test_10_potato_6c_all_night_is_green(self) -> None:
        forecast = _hourly_readings([7.0, 6.0, 6.0, 8.0])
        result = assess_frost_risk("potato", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "green")
        self.assertEqual(result["min_temp_c"], 6.0)
        self.assertEqual(result["danger_hours"], [])
        self.assertIsNone(result["missing_data_message"])

    def test_11_potato_no_stage_given_still_gives_result_not_grey(self) -> None:
        forecast = _hourly_readings([2.5, 2.5, 3.5])
        result_none = assess_frost_risk("potato", None, forecast, FRESH_FETCH, now=NOW)
        result_empty = assess_frost_risk("potato", "", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result_none["status"], "yellow")
        self.assertIsNone(result_none["missing_data_message"])
        self.assertEqual(result_empty["status"], "yellow")
        self.assertIsNone(result_empty["missing_data_message"])

    def test_12_potato_empty_forecast_is_grey(self) -> None:
        result = assess_frost_risk("potato", None, [], FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("forecast", result["missing_data_message"].lower())


class TestCitrusRiskEngine(unittest.TestCase):
    """Tests covering Citrus plant-part thresholds and unreviewed-stage safety."""

    def test_citrus_new_flush_below_threshold_is_red(self) -> None:
        forecast = _hourly_readings([1.0, -2.5, 1.0])
        result = assess_frost_risk("citrus", "new_flush", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertEqual(result["crop_name"], "Citrus")
        self.assertEqual(result["stage_name"], "New leaf flush")
        self.assertEqual(result["threshold_c"], -2.2)
        self.assertEqual(len(result["danger_hours"]), 1)

    def test_citrus_fruit_4_hours_is_red_but_2_hours_is_yellow(self) -> None:
        red_forecast = _hourly_readings([1.0, -2.5, -2.5, -2.5, -2.5, 1.0])
        red_res = assess_frost_risk(
            "citrus", "fruit_round_orange", red_forecast, FRESH_FETCH, now=NOW
        )
        self.assertEqual(red_res["status"], "red")

        short_forecast = _hourly_readings([1.0, -2.5, -2.5, 1.0])
        yellow_res = assess_frost_risk(
            "citrus", "fruit_round_orange", short_forecast, FRESH_FETCH, now=NOW
        )
        self.assertEqual(yellow_res["status"], "yellow")

    def test_citrus_new_flush_warm_night_is_green(self) -> None:
        forecast = _hourly_readings([5.0, 4.0, 6.0])
        result = assess_frost_risk("citrus", "new_flush", forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "green")

    def test_citrus_flowers_needs_expert_review_never_returns_green(self) -> None:
        # Even on a warm night (18 C), a stage marked needs_expert_review must return Grey.
        warm_forecast = _hourly_readings([18.0, 19.0, 20.0])
        result = assess_frost_risk("citrus", "flowers", warm_forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIsNotNone(result["missing_data_message"])
        self.assertIn("expert review", result["missing_data_message"].lower())

    def test_citrus_missing_stage_is_grey(self) -> None:
        forecast = _hourly_readings([5.0, 4.0])
        result = assess_frost_risk("citrus", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "grey")
        self.assertIn("stage", result["missing_data_message"].lower())


class TestSugarcaneRiskEngine(unittest.TestCase):
    """Tests covering Sugarcane severity ladder rules."""

    def test_sugarcane_minus_2_5c_is_red(self) -> None:
        forecast = _hourly_readings([2.0, -2.5, 1.0])
        result = assess_frost_risk("sugarcane", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertEqual(result["crop_name"], "Sugarcane")
        self.assertEqual(result["min_temp_c"], -2.5)

    def test_sugarcane_gap_minus_3_5c_uses_higher_severity_red(self) -> None:
        forecast = _hourly_readings([1.0, -3.5, 0.0])
        result = assess_frost_risk("sugarcane", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "red")
        self.assertTrue(any("moderate" in r.lower() for r in result["reasons"]))

    def test_sugarcane_minus_1c_is_yellow(self) -> None:
        forecast = _hourly_readings([3.0, -1.0, 2.0])
        result = assess_frost_risk("sugarcane", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "yellow")

    def test_sugarcane_6c_is_green(self) -> None:
        forecast = _hourly_readings([8.0, 6.0, 7.0])
        result = assess_frost_risk("sugarcane", None, forecast, FRESH_FETCH, now=NOW)

        self.assertEqual(result["status"], "green")


if __name__ == "__main__":
    unittest.main()
