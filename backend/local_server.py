"""Tiny local HTTP server for testing KhetRakshak AI without AWS.

Uses only Python's standard library (`http.server`) and forwards POST and
OPTIONS requests to `lambda_handler` in `frost_plan/handler.py` using the
same event dictionary shape that API Gateway sends.
"""

from __future__ import annotations

import argparse
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# Allow running from repo root (`python backend/local_server.py`) or `backend/`.
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from frost_plan.handler import lambda_handler  # noqa: E402

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8000


class LocalLambdaHandler(BaseHTTPRequestHandler):
    """HTTP request handler that bridges local requests to `lambda_handler`."""

    def _send_lambda_response(self, response: dict[str, Any]) -> None:
        status_code = int(response.get("statusCode", 200))
        headers = response.get("headers") or {}
        body_text = response.get("body", "")
        body_bytes = body_text.encode("utf-8") if isinstance(body_text, str) else b""

        self.send_response(status_code)
        for key, value in headers.items():
            self.send_header(str(key), str(value))
        self.send_header("Content-Length", str(len(body_bytes)))
        self.end_headers()
        if body_bytes:
            self.wfile.write(body_bytes)

    def _build_event(self, method: str, body_text: str | None = None) -> dict[str, Any]:
        return {
            "httpMethod": method,
            "path": self.path,
            "headers": dict(self.headers.items()),
            "body": body_text,
        }

    def do_OPTIONS(self) -> None:
        """Handle browser CORS preflight requests."""
        response = lambda_handler(self._build_event("OPTIONS"), None)
        self._send_lambda_response(response)

    def do_POST(self) -> None:
        """Forward JSON POST body to `lambda_handler`."""
        try:
            content_length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            content_length = 0

        raw_bytes = self.rfile.read(content_length) if content_length > 0 else b""
        try:
            body_text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            body_text = ""

        response = lambda_handler(self._build_event("POST", body_text), None)
        self._send_lambda_response(response)

    def do_GET(self) -> None:
        """Simple status endpoint when someone opens localhost:8000 in a browser."""
        payload = json.dumps(
            {
                "service": "KhetRakshak AI local backend",
                "status": "ok",
                "usage": "Send POST JSON requests with action 'crops' or 'frost_plan'.",
            }
        )
        self._send_lambda_response(
            {
                "statusCode": 200,
                "headers": {
                    "Content-Type": "application/json",
                    "Access-Control-Allow-Origin": "*",
                },
                "body": payload,
            }
        )

    def log_message(self, format: str, *args: Any) -> None:
        """Keep console logs short and readable."""
        sys.stdout.write(f"[backend] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()


def create_server(
    host: str = DEFAULT_HOST, port: int = DEFAULT_PORT
) -> ThreadingHTTPServer:
    """Create the local HTTP server (port=0 picks a free ephemeral port for tests)."""
    return ThreadingHTTPServer((host, port), LocalLambdaHandler)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the KhetRakshak AI local backend server."
    )
    parser.add_argument("--host", default=DEFAULT_HOST, help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Port (default: 8000)")
    args = parser.parse_args()

    server = create_server(args.host, args.port)
    print(
        f"KhetRakshak AI local backend running at http://localhost:{server.server_port} "
        f"(Press Ctrl+C to stop)",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping local backend server...", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
