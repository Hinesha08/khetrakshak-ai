"""Tests for the local HTTP server (`backend/local_server.py`)."""

from __future__ import annotations

import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from local_server import create_server  # noqa: E402


class TestLocalServer(unittest.TestCase):
    """Verify the local stdlib server bridges HTTP requests to lambda_handler."""

    def setUp(self) -> None:
        self.server = create_server("127.0.0.1", 0)
        self.port = self.server.server_port
        self.thread = threading.Thread(
            target=self.server.serve_forever, daemon=True
        )
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def test_post_crops_returns_crop_list_and_cors_headers(self) -> None:
        url = f"http://127.0.0.1:{self.port}/"
        body = json.dumps({"action": "crops"}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Access-Control-Allow-Origin"), "*")
            data = json.loads(resp.read().decode("utf-8"))

        crops_by_id = {crop["id"]: crop for crop in data["crops"]}
        self.assertTrue(crops_by_id["wheat"]["enabled"])
        self.assertTrue(crops_by_id["apple"]["enabled"])
        self.assertTrue(crops_by_id["potato"]["enabled"])
        self.assertIsInstance(data["coming_soon"], list)
        self.assertTrue(len(data["coming_soon"]) > 0)

    def test_options_preflight_returns_200_with_cors_headers(self) -> None:
        url = f"http://127.0.0.1:{self.port}/"
        req = urllib.request.Request(url, method="OPTIONS")
        with urllib.request.urlopen(req, timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Access-Control-Allow-Origin"), "*")
            self.assertIn("POST", resp.headers.get("Access-Control-Allow-Methods", ""))

    def test_post_frost_plan_returns_grey_when_forecast_fails(self) -> None:
        url = f"http://127.0.0.1:{self.port}/"
        body = json.dumps(
            {
                "action": "frost_plan",
                "crop": "wheat",
                "stage": "flowering",
                "latitude": 31.10,
                "longitude": 77.17,
                "language": "en",
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with patch(
            "frost_plan.handler.fetch_hourly_forecast",
            return_value={
                "ok": False,
                "source": "Open-Meteo",
                "forecast_fetched_at": None,
                "readings": [],
                "error": "Open-Meteo request timed out after 8 seconds.",
            },
        ):
            with urllib.request.urlopen(req, timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                data = json.loads(resp.read().decode("utf-8"))

        self.assertEqual(data["status"], "grey")
        self.assertIn("timed out", data["missing_data_message"].lower())
        self.assertFalse(data["explanation"]["ai"])

    def test_post_invalid_json_returns_400_error(self) -> None:
        url = f"http://127.0.0.1:{self.port}/"
        req = urllib.request.Request(
            url,
            data=b"{bad json",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=5)

        self.assertEqual(ctx.exception.code, 400)
        ctx.exception.close()


if __name__ == "__main__":
    unittest.main()
