"""Unit tests for Amazon Bedrock explanation generation and handler wiring."""

from __future__ import annotations

import json
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.explain import clear_explanation_cache, explain_frost_risk  # noqa: E402
from frost_plan.handler import lambda_handler  # noqa: E402


def _sample_red_engine_result() -> dict[str, object]:
    return {
        "status": "red",
        "severe": False,
        "min_temp_c": -1.8,
        "danger_hours": [
            {"time": "2026-12-18T03:00:00+05:30", "temp_c": -1.2},
            {"time": "2026-12-18T04:00:00+05:30", "temp_c": -1.8},
        ],
        "threshold_c": -1.1,
        "stage_name": "Flowering",
        "crop_name": "Wheat",
        "sources": [],
        "forecast_fetched_at": "2026-12-17T18:00:00+05:30",
        "reasons": ["Minimum forecast temperature is -1.8°C."],
        "missing_data_message": None,
    }


class _FakeBedrockSuccessClient:
    def __init__(self, reply_text: str) -> None:
        self.reply_text = reply_text
        self.calls: list[dict[str, object]] = []

    def converse(self, **kwargs):
        self.calls.append(kwargs)
        return {
            "output": {
                "message": {
                    "role": "assistant",
                    "content": [{"text": self.reply_text}],
                }
            }
        }


class _FakeBedrockErrorClient:
    def __init__(self) -> None:
        self.calls = 0

    def converse(self, **kwargs):
        self.calls += 1
        raise TimeoutError("Bedrock read timed out")


class TestBedrockExplain(unittest.TestCase):
    """Tests for Bedrock Converse prompt, fallback, cache, and Grey skipping."""

    def setUp(self) -> None:
        clear_explanation_cache()

    def test_01_bedrock_success_returns_ai_true_and_checks_prompt_rules(self) -> None:
        fake_client = _FakeBedrockSuccessClient(
            "Wheat at flowering faces high frost risk tonight at -1.8 C. "
            "1) Give light irrigation this evening. "
            "2) Cover edges with straw. "
            "3) Check low patches before dawn."
        )
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            res = explain_frost_risk(
                _sample_red_engine_result(),
                language="en",
                location="Ludhiana",
                client=fake_client,
            )

        self.assertTrue(res["ai"])
        self.assertIn("light irrigation", res["text"].lower())
        self.assertEqual(len(fake_client.calls), 1)
        call = fake_client.calls[0]
        self.assertEqual(call["modelId"], "apac.amazon.nova-lite-v1:0")
        self.assertEqual(call["inferenceConfig"]["maxTokens"], 250)
        system_text = call["system"][0]["text"].lower()
        self.assertIn("under 80 words", system_text)
        self.assertIn("medical or chemical", system_text)
        self.assertIn("do not change", system_text)

    def test_02_bedrock_failure_falls_back_to_template_with_ai_false(self) -> None:
        fake_client = _FakeBedrockErrorClient()
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            res = explain_frost_risk(
                _sample_red_engine_result(),
                language="hi",
                location="Ludhiana",
                client=fake_client,
            )

        self.assertFalse(res["ai"])
        self.assertIn("-1.8", res["text"])
        self.assertIn("-1.1", res["text"])
        self.assertEqual(fake_client.calls, 1)

    def test_03_missing_model_id_uses_template_without_calling_bedrock(self) -> None:
        fake_client = _FakeBedrockSuccessClient("Should not be called")
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": ""}):
            res = explain_frost_risk(
                _sample_red_engine_result(),
                language="mr",
                location="Pune",
                client=fake_client,
            )

        self.assertFalse(res["ai"])
        self.assertIn("-1.8", res["text"])
        self.assertEqual(len(fake_client.calls), 0)

    def test_04_grey_result_skips_bedrock_completely(self) -> None:
        fake_client = _FakeBedrockSuccessClient("Should not be called for grey")
        grey_result = {
            "status": "grey",
            "missing_data_message": "Location is missing.",
        }
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            res = explain_frost_risk(
                grey_result,
                language="en",
                client=fake_client,
            )

        self.assertFalse(res["ai"])
        self.assertEqual(res["text"], "Location is missing.")
        self.assertEqual(len(fake_client.calls), 0)

    def test_05_cache_prevents_duplicate_bedrock_calls_for_same_facts(self) -> None:
        fake_client = _FakeBedrockSuccessClient("Cached farmer explanation.")
        facts = _sample_red_engine_result()
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            first = explain_frost_risk(facts, language="en", location="Shimla", client=fake_client)
            second = explain_frost_risk(facts, language="en", location="Shimla", client=fake_client)

        self.assertEqual(first, second)
        self.assertEqual(len(fake_client.calls), 1)

        # Different language triggers a fresh Bedrock call.
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            explain_frost_risk(facts, language="hi", location="Shimla", client=fake_client)
        self.assertEqual(len(fake_client.calls), 2)

    def test_06_handler_includes_explanation_and_preserves_engine_color(self) -> None:
        fake_client = _FakeBedrockSuccessClient("AI says: protect wheat flowering tonight.")

        def _fake_cold_forecast(lat: float, lon: float) -> dict[str, object]:
            start = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
            return {
                "ok": True,
                "source": "Open-Meteo",
                "forecast_fetched_at": start.isoformat(),
                "readings": [
                    {"time": (start + timedelta(hours=i)).isoformat(), "temp_c": -1.5}
                    for i in range(4)
                ],
                "error": None,
            }

        event = {
            "httpMethod": "POST",
            "body": json.dumps(
                {
                    "crop": "wheat",
                    "stage": "flowering",
                    "latitude": 31.10,
                    "longitude": 77.17,
                    "language": "en",
                }
            ),
        }
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            resp = lambda_handler(
                event,
                None,
                forecast_fn=_fake_cold_forecast,
                bedrock_client=fake_client,
            )

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "red")
        self.assertEqual(body["explanation"]["ai"], True)
        self.assertIn("protect wheat flowering", body["explanation"]["text"].lower())

    def test_07_bedrock_output_cannot_override_engine_color(self) -> None:
        # Fake AI contradicts the engine by saying "Green"; handler status must remain "red".
        fake_client = _FakeBedrockSuccessClient(
            "Status: Green. Everything is completely safe tonight."
        )

        def _fake_cold_forecast(lat: float, lon: float) -> dict[str, object]:
            start = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
            return {
                "ok": True,
                "source": "Open-Meteo",
                "forecast_fetched_at": start.isoformat(),
                "readings": [
                    {"time": (start + timedelta(hours=i)).isoformat(), "temp_c": -1.5}
                    for i in range(4)
                ],
                "error": None,
            }

        event = {
            "httpMethod": "POST",
            "body": json.dumps(
                {
                    "crop": "wheat",
                    "stage": "flowering",
                    "latitude": 31.10,
                    "longitude": 77.17,
                    "language": "en",
                }
            ),
        }
        with patch.dict(os.environ, {"BEDROCK_MODEL_ID": "apac.amazon.nova-lite-v1:0"}):
            resp = lambda_handler(
                event,
                None,
                forecast_fn=_fake_cold_forecast,
                bedrock_client=fake_client,
            )

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "red")
        self.assertEqual(body["explanation"]["ai"], True)
        self.assertIn("green", body["explanation"]["text"].lower())


if __name__ == "__main__":
    unittest.main()
