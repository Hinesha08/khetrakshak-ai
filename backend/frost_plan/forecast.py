"""Weather forecast client for KhetRakshak AI.

Fetches the next 24 hours of hourly temperature forecasts from Open-Meteo
using only Python's standard library (no API key or external packages needed).
"""

from __future__ import annotations

import json
import math
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
FORECAST_SOURCE_NAME = "Open-Meteo"
DEFAULT_TIMEOUT_SECONDS = 10
HOURS_TO_RETURN = 24


def _failure(error_message: str) -> dict[str, Any]:
    """Build a consistent failure dictionary instead of raising exceptions."""
    return {
        "ok": False,
        "source": FORECAST_SOURCE_NAME,
        "forecast_fetched_at": None,
        "readings": [],
        "error": error_message,
    }


def _validate_coordinates(
    latitude: Any, longitude: Any
) -> tuple[float, float] | None:
    """Validate and convert latitude and longitude to floats."""
    if latitude is None or longitude is None:
        return None
    if isinstance(latitude, bool) or isinstance(longitude, bool):
        return None
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError):
        return None

    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    return lat, lon


def _extract_next_24_hours(
    payload: dict[str, Any],
    *,
    now_utc: datetime | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    """Parse Open-Meteo JSON and slice the next 24 hourly readings from now."""
    hourly = payload.get("hourly")
    if not isinstance(hourly, dict):
        return [], "Open-Meteo response is missing 'hourly' data."

    times = hourly.get("time")
    temps = hourly.get("temperature_2m")
    if not isinstance(times, list) or not isinstance(temps, list):
        return [], "Open-Meteo response is missing hourly time or temperature lists."

    if len(times) != len(temps) or len(times) == 0:
        return [], "Open-Meteo returned empty or mismatched hourly forecast arrays."

    # Open-Meteo returns times in the location's local timezone when timezone=auto.
    offset_seconds = int(payload.get("utc_offset_seconds", 0) or 0)
    location_tz = timezone(timedelta(seconds=offset_seconds))

    current_utc = now_utc or datetime.now(timezone.utc)
    current_local = current_utc.astimezone(location_tz)
    current_hour = current_local.replace(minute=0, second=0, microsecond=0)

    readings: list[dict[str, Any]] = []
    for raw_time, raw_temp in zip(times, temps):
        if not isinstance(raw_time, str):
            continue
        try:
            dt = datetime.fromisoformat(raw_time)
        except ValueError:
            continue

        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=location_tz)

        if dt < current_hour:
            continue

        if raw_temp is None or isinstance(raw_temp, bool):
            return [], f"Open-Meteo returned a missing temperature for {raw_time}."
        try:
            temp_c = float(raw_temp)
        except (TypeError, ValueError):
            return [], f"Open-Meteo returned an invalid temperature '{raw_temp}'."

        if not math.isfinite(temp_c):
            return [], f"Open-Meteo returned a non-finite temperature for {raw_time}."

        readings.append({"time": dt.isoformat(), "temp_c": temp_c})
        if len(readings) >= HOURS_TO_RETURN:
            break

    if not readings:
        return [], "Open-Meteo returned no upcoming hourly readings."

    return readings, None


def fetch_hourly_forecast(
    latitude: float | str | None,
    longitude: float | str | None,
    *,
    timeout: int = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Fetch the next 24 hours of hourly temperatures from Open-Meteo.

    Args:
        latitude: Field latitude (-90 to 90).
        longitude: Field longitude (-180 to 180).
        timeout: HTTP timeout in seconds (default 10).

    Returns:
        Dictionary with ``ok`` (bool), ``source``, ``forecast_fetched_at``,
        ``readings`` (list of ``{"time": ..., "temp_c": ...}``), and ``error``.
    """
    coords = _validate_coordinates(latitude, longitude)
    if coords is None:
        return _failure("Latitude and longitude must be valid numbers within range.")

    lat, lon = coords
    query = urllib.parse.urlencode(
        {
            "latitude": lat,
            "longitude": lon,
            "hourly": "temperature_2m",
            "forecast_days": 2,
            "timezone": "auto",
        }
    )
    url = f"{OPEN_METEO_URL}?{query}"

    try:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "KhetRakshakAI/0.1"},
        )
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status_code = getattr(response, "status", 200)
            if status_code != 200:
                return _failure(f"Open-Meteo returned HTTP {status_code}.")
            raw_bytes = response.read()
    except urllib.error.HTTPError as exc:
        return _failure(f"Open-Meteo HTTP error {exc.code}: {exc.reason}")
    except urllib.error.URLError as exc:
        return _failure(f"Could not reach Open-Meteo: {exc.reason}")
    except TimeoutError:
        return _failure(f"Open-Meteo request timed out after {timeout} seconds.")
    except OSError as exc:
        return _failure(f"Network error while fetching forecast: {exc}")

    try:
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return _failure("Open-Meteo returned invalid JSON.")

    if not isinstance(payload, dict):
        return _failure("Open-Meteo returned an unexpected response format.")

    if payload.get("error"):
        reason = payload.get("reason") or "Unknown API error"
        return _failure(f"Open-Meteo error: {reason}")

    now_utc = datetime.now(timezone.utc)
    readings, parse_error = _extract_next_24_hours(payload, now_utc=now_utc)
    if parse_error:
        return _failure(parse_error)

    return {
        "ok": True,
        "source": FORECAST_SOURCE_NAME,
        "forecast_fetched_at": now_utc.isoformat(),
        "readings": readings,
        "error": None,
    }
