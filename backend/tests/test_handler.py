"""Unit tests for the KhetRakshak AI Lambda handler (offline with fake forecasts)."""

from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.forecast import (  # noqa: E402
    DEFAULT_TIMEOUT_SECONDS,
    fetch_hourly_forecast,
)
from frost_plan.handler import lambda_handler  # noqa: E402
from frost_plan.risk_engine import (  # noqa: E402
    DEFAULT_THRESHOLDS_PATH,
    resolve_default_thresholds_path,
)


def _make_fake_readings(temps: list[float]) -> list[dict[str, object]]:
    """Build hourly readings starting from the current UTC hour."""
    start = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    return [
        {"time": (start + timedelta(hours=i)).isoformat(), "temp_c": temp}
        for i, temp in enumerate(temps)
    ]


def _fake_success_forecast(temps: list[float]):
    """Return a fake forecast fetcher yielding the supplied temperatures."""

    def _fetcher(latitude: float, longitude: float) -> dict[str, object]:
        return {
            "ok": True,
            "source": "Open-Meteo",
            "forecast_fetched_at": datetime.now(timezone.utc).isoformat(),
            "readings": _make_fake_readings(temps),
            "error": None,
        }

    return _fetcher


def _fake_failed_forecast(latitude: float, longitude: float) -> dict[str, object]:
    """Simulate a failed or timed-out Open-Meteo request."""
    return {
        "ok": False,
        "source": "Open-Meteo",
        "forecast_fetched_at": None,
        "readings": [],
        "error": "Open-Meteo request timed out after 10 seconds.",
    }


class TestLambdaHandler(unittest.TestCase):
    """Tests covering API Gateway formatting, crops list, and frost_plan flows."""

    def test_01_action_crops_returns_enabled_crops_and_coming_soon(self) -> None:
        event = {"httpMethod": "POST", "body": json.dumps({"action": "crops"})}
        response = lambda_handler(event, None)

        self.assertEqual(response["statusCode"], 200)
        body = json.loads(response["body"])

        crops_by_id = {c["id"]: c for c in body["crops"]}
        self.assertTrue(crops_by_id["wheat"]["enabled"])
        self.assertTrue(crops_by_id["apple"]["enabled"])
        self.assertTrue(crops_by_id["potato"]["enabled"])
        self.assertTrue(crops_by_id["citrus"]["enabled"])
        self.assertTrue(crops_by_id["sugarcane"]["enabled"])
        self.assertFalse(crops_by_id["mango"]["enabled"])

        # Citrus exposes plant parts as stages, with unreviewed 'flowers' flagged.
        citrus_stages = {s["id"]: s for s in crops_by_id["citrus"]["stages"]}
        self.assertFalse(citrus_stages["new_flush"]["needs_expert_review"])
        self.assertTrue(citrus_stages["flowers"]["needs_expert_review"])

        # Crops with stages include id and label; potato & sugarcane have no stages key.
        self.assertIn("stages", crops_by_id["wheat"])
        self.assertEqual(crops_by_id["wheat"]["stages"][0]["id"], "tillering")
        self.assertEqual(crops_by_id["wheat"]["stages"][0]["label"], "Tillering")
        self.assertNotIn("stages", crops_by_id["potato"])
        self.assertNotIn("stages", crops_by_id["sugarcane"])

        self.assertIsInstance(body["coming_soon"], list)
        self.assertTrue(len(body["coming_soon"]) > 0)

    def test_02_wheat_flowering_cold_fake_forecast_is_red_with_readings(self) -> None:
        payload = {
            "crop": "wheat",
            "stage": "flowering",
            "latitude": 18.52,
            "longitude": 73.86,
            "language": "hi",
        }
        event = {"httpMethod": "POST", "body": json.dumps(payload)}
        fake_fn = _fake_success_forecast([2.0, -1.5, -1.5, -1.5, 3.0])

        response = lambda_handler(event, None, forecast_fn=fake_fn)
        self.assertEqual(response["statusCode"], 200)

        body = json.loads(response["body"])
        self.assertEqual(body["status"], "red")
        self.assertEqual(body["forecast_source"], "Open-Meteo")
        self.assertEqual(body["language"], "hi")
        self.assertIsNotNone(body["forecast_fetched_at"])
        self.assertEqual(len(body["hourly_readings"]), 5)
        self.assertTrue(len(body["reasons"]) > 0)
        self.assertTrue(len(body["sources"]) > 0)
        self.assertIn("Krishi Vigyan Kendra", body["disclaimer"])

    def test_03_fake_forecast_failure_returns_grey_http_200(self) -> None:
        payload = {
            "crop": "wheat",
            "stage": "flowering",
            "latitude": 18.52,
            "longitude": 73.86,
        }
        event = {"httpMethod": "POST", "body": json.dumps(payload)}

        with patch(
            "frost_plan.handler.fetch_hourly_forecast", side_effect=_fake_failed_forecast
        ):
            response = lambda_handler(event, None)

        self.assertEqual(response["statusCode"], 200)
        body = json.loads(response["body"])
        self.assertEqual(body["status"], "grey")
        self.assertIn("timed out", body["missing_data_message"].lower())
        self.assertEqual(body["forecast_source"], "Open-Meteo")
        self.assertEqual(body["hourly_readings"], [])

    def test_04_missing_lat_lon_returns_grey_with_message(self) -> None:
        payload = {"crop": "wheat", "stage": "flowering"}
        event = {"httpMethod": "POST", "body": json.dumps(payload)}

        response = lambda_handler(event, None, forecast_fn=_fake_success_forecast([5.0]))
        self.assertEqual(response["statusCode"], 200)

        body = json.loads(response["body"])
        self.assertEqual(body["status"], "grey")
        self.assertIsNotNone(body["missing_data_message"])
        self.assertIn("location", body["missing_data_message"].lower())

    def test_05_potato_with_no_stage_gives_real_result(self) -> None:
        payload = {
            "crop": "potato",
            "latitude": 28.61,
            "longitude": 77.21,
        }
        event = {"httpMethod": "POST", "body": json.dumps(payload)}
        fake_fn = _fake_success_forecast([4.0, -0.5, 3.0])

        response = lambda_handler(event, None, forecast_fn=fake_fn)
        self.assertEqual(response["statusCode"], 200)

        body = json.loads(response["body"])
        self.assertEqual(body["status"], "red")
        self.assertEqual(body["crop_name"], "Potato")
        self.assertIsNone(body["stage_name"])
        self.assertIsNone(body["missing_data_message"])

    def test_06_invalid_json_body_returns_400(self) -> None:
        event = {"httpMethod": "POST", "body": "{not valid json"}
        response = lambda_handler(event, None)

        self.assertEqual(response["statusCode"], 400)
        body = json.loads(response["body"])
        self.assertIn("error", body)

    def test_07_options_request_returns_200_with_cors_headers(self) -> None:
        event = {"httpMethod": "OPTIONS"}
        response = lambda_handler(event, None)

        self.assertEqual(response["statusCode"], 200)
        headers = response["headers"]
        self.assertEqual(headers["Access-Control-Allow-Origin"], "*")
        self.assertIn("OPTIONS", headers["Access-Control-Allow-Methods"])
        self.assertIn("Content-Type", headers["Access-Control-Allow-Headers"])

    def test_08_body_can_arrive_as_string_or_dict(self) -> None:
        payload = {
            "crop": "wheat",
            "stage": "flowering",
            "latitude": 18.52,
            "longitude": 73.86,
        }
        fake_fn = _fake_success_forecast([6.0, 7.0, 8.0])

        res_str = lambda_handler(
            {"httpMethod": "POST", "body": json.dumps(payload)},
            None,
            forecast_fn=fake_fn,
        )
        res_dict_body = lambda_handler(
            {"httpMethod": "POST", "body": payload},
            None,
            forecast_fn=fake_fn,
        )
        res_direct = lambda_handler(payload, None, forecast_fn=fake_fn)

        for res in (res_str, res_dict_body, res_direct):
            self.assertEqual(res["statusCode"], 200)
            self.assertEqual(json.loads(res["body"])["status"], "green")

    def test_crop_data_path_env_var_is_respected(self) -> None:
        event = {"httpMethod": "POST", "body": json.dumps({"action": "crops"})}
        with patch.dict(os.environ, {"CROP_DATA_PATH": str(DEFAULT_THRESHOLDS_PATH)}):
            response = lambda_handler(event, None)

        self.assertEqual(response["statusCode"], 200)
        self.assertTrue(len(json.loads(response["body"])["crops"]) > 0)

    def test_lambda_function_url_v2_post_and_base64_body(self) -> None:
        payload = {
            "action": "frost_plan",
            "crop": "wheat",
            "stage": "flowering",
            "latitude": 18.52,
            "longitude": 73.86,
        }
        encoded = base64.b64encode(json.dumps(payload).encode("utf-8")).decode("utf-8")
        event_v2 = {
            "version": "2.0",
            "requestContext": {"http": {"method": "POST", "path": "/"}},
            "isBase64Encoded": True,
            "body": encoded,
        }
        response = lambda_handler(
            event_v2, None, forecast_fn=_fake_success_forecast([4.0, 5.0, 6.0])
        )
        self.assertEqual(response["statusCode"], 200)
        body = json.loads(response["body"])
        self.assertEqual(body["status"], "green")

    def test_lambda_function_url_v2_options_and_cors_env_vars(self) -> None:
        options_v2 = {
            "version": "2.0",
            "requestContext": {"http": {"method": "OPTIONS", "path": "/"}},
        }
        with patch.dict(
            os.environ,
            {
                "ALLOWED_ORIGIN": "https://main.example.amplifyapp.com",
                "HANDLER_ADDS_CORS": "true",
            },
        ):
            resp = lambda_handler(options_v2, None)

        self.assertEqual(resp["statusCode"], 200)
        self.assertEqual(
            resp["headers"]["Access-Control-Allow-Origin"],
            "https://main.example.amplifyapp.com",
        )

        # When Function URL handles CORS, HANDLER_ADDS_CORS=false avoids duplicate headers.
        with patch.dict(
            os.environ,
            {
                "ALLOWED_ORIGIN": "https://main.example.amplifyapp.com",
                "HANDLER_ADDS_CORS": "false",
            },
        ):
            resp_no_cors = lambda_handler(options_v2, None)

        self.assertEqual(resp_no_cors["statusCode"], 200)
        self.assertNotIn("Access-Control-Allow-Origin", resp_no_cors["headers"])
        self.assertEqual(resp_no_cors["headers"]["Content-Type"], "application/json")

    def test_resolve_thresholds_path_works_in_lambda_zip_layout(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            fake_module = root / "frost_plan" / "risk_engine.py"
            fake_module.parent.mkdir(parents=True)
            fake_module.write_text("# stub", encoding="utf-8")

            bundled_data = root / "data" / "crop_thresholds.json"
            bundled_data.parent.mkdir(parents=True)
            bundled_data.write_text("{}", encoding="utf-8")

            resolved = resolve_default_thresholds_path(fake_module)
            self.assertEqual(resolved, bundled_data.resolve())

    def test_forecast_timeout_is_8s_and_returns_grey_without_crashing(self) -> None:
        self.assertEqual(DEFAULT_TIMEOUT_SECONDS, 8)
        with patch("urllib.request.urlopen", side_effect=TimeoutError("timed out")) as mock_open:
            forecast = fetch_hourly_forecast(18.52, 73.86)

        self.assertFalse(forecast["ok"])
        self.assertIn("timed out", forecast["error"].lower())
        self.assertEqual(mock_open.call_args.kwargs.get("timeout"), 8)

        with patch("urllib.request.urlopen", side_effect=TimeoutError("timed out")):
            resp = lambda_handler(
                {
                    "httpMethod": "POST",
                    "body": json.dumps(
                        {
                            "crop": "wheat",
                            "stage": "flowering",
                            "latitude": 18.52,
                            "longitude": 73.86,
                        }
                    ),
                },
                None,
            )

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "grey")
        self.assertIn("timed out", body["missing_data_message"].lower())

    def test_citrus_unreviewed_stage_returns_grey_from_handler(self) -> None:
        event = {
            "httpMethod": "POST",
            "body": json.dumps(
                {
                    "crop": "citrus",
                    "stage": "flowers",
                    "latitude": 21.15,
                    "longitude": 79.09,
                }
            ),
        }
        resp = lambda_handler(
            event, None, forecast_fn=_fake_success_forecast([18.0, 19.0])
        )
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "grey")
        self.assertIn("expert review", body["missing_data_message"].lower())

    def test_api_gateway_proxy_event_returns_engine_color_unchanged(self) -> None:
        from frost_plan.risk_engine import assess_frost_risk, load_thresholds

        fake_fn = _fake_success_forecast([1.0, -2.5, -3.0, -2.8, 0.5])
        forecast = fake_fn(31.10, 77.17)
        expected = assess_frost_risk(
            crop_id="wheat",
            stage_id="flowering",
            hourly_forecast=forecast["readings"],
            forecast_fetched_at=forecast["forecast_fetched_at"],
            thresholds_data=load_thresholds(DEFAULT_THRESHOLDS_PATH),
        )

        api_gw_proxy_event = {
            "resource": "/frost-plan",
            "path": "/frost-plan",
            "httpMethod": "POST",
            "headers": {"Origin": "http://localhost:5173", "Content-Type": "application/json"},
            "requestContext": {"resourcePath": "/frost-plan", "httpMethod": "POST", "stage": "Prod"},
            "isBase64Encoded": False,
            "body": json.dumps(
                {
                    "action": "frost_plan",
                    "crop": "wheat",
                    "stage": "flowering",
                    "latitude": 31.10,
                    "longitude": 77.17,
                    "language": "en",
                }
            ),
        }

        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": ""}):
            resp = lambda_handler(api_gw_proxy_event, None, forecast_fn=fake_fn)

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], expected["status"])
        self.assertEqual(body["status"], "red")
        self.assertFalse(body["explanation"]["ai"])


if __name__ == "__main__":
    unittest.main()
