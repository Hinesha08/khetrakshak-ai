"""Frost risk engine for KhetRakshak AI.

Code decides the risk color (Red, Yellow, Green, or Grey) strictly from
sourced crop thresholds in ``data/crop_thresholds.json``. When required data
is missing, stale, or not yet validated for a crop, it returns ``grey``
instead of guessing.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

# Default path to the sourced thresholds file in this repository.
DEFAULT_THRESHOLDS_PATH = (
    Path(__file__).resolve().parents[2] / "data" / "crop_thresholds.json"
)

# Forecasts older than 12 hours are treated as stale (Grey).
MAX_FORECAST_AGE_HOURS = 12

# Default fallback margin if global_rules.yellow_margin_c is absent.
DEFAULT_YELLOW_MARGIN_C = 2.0


def load_thresholds(
    thresholds_path: str | Path | None = None,
) -> dict[str, Any]:
    """Load crop threshold data from JSON."""
    path = Path(thresholds_path) if thresholds_path else DEFAULT_THRESHOLDS_PATH
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _parse_datetime(value: datetime | str | None) -> datetime | None:
    """Parse an ISO-8601 string or datetime object; return None if missing/invalid."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        # Support trailing 'Z' (UTC) across Python versions.
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            return datetime.fromisoformat(text)
        except ValueError:
            return None
    return None


def _format_timestamp(value: datetime | str | None) -> str | None:
    """Convert a datetime or string timestamp into a clean string for output."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    text = str(value).strip()
    return text or None


def _hours_since_fetched(
    fetched_dt: datetime,
    now: datetime | str | None = None,
) -> float:
    """Return how many hours old the forecast is relative to ``now``."""
    now_dt = _parse_datetime(now)
    if now_dt is None:
        # Match awareness of fetched_dt so subtraction never fails.
        now_dt = (
            datetime.now(timezone.utc)
            if fetched_dt.tzinfo is not None
            else datetime.now()
        )
    elif (fetched_dt.tzinfo is None) != (now_dt.tzinfo is None):
        # If only one side has a timezone, assume UTC on the naive one.
        if fetched_dt.tzinfo is None:
            fetched_dt = fetched_dt.replace(tzinfo=timezone.utc)
        if now_dt.tzinfo is None:
            now_dt = now_dt.replace(tzinfo=timezone.utc)

    age: timedelta = now_dt - fetched_dt
    return age.total_seconds() / 3600.0


def _make_grey_result(
    *,
    missing_data_message: str,
    reasons: list[str] | None = None,
    crop_name: str | None = None,
    stage_name: str | None = None,
    threshold_c: float | None = None,
    sources: list[dict[str, str]] | None = None,
    forecast_fetched_at: datetime | str | None = None,
) -> dict[str, Any]:
    """Build a standard Grey response when data is missing, stale, or unvalidated."""
    return {
        "status": "grey",
        "min_temp_c": None,
        "danger_hours": [],
        "threshold_c": threshold_c,
        "stage_name": stage_name,
        "crop_name": crop_name,
        "sources": sources if sources is not None else [],
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons if reasons is not None else [missing_data_message],
        "missing_data_message": missing_data_message,
    }


def _parse_hourly_forecast(
    hourly_forecast: list[dict[str, Any]] | None,
) -> tuple[list[dict[str, Any]], str | None]:
    """Validate and normalize hourly forecast readings.

    Returns ``(readings, error_message)``. Each reading has ``time`` and ``temp_c``.
    """
    if not hourly_forecast:
        return [], "Hourly forecast is missing or empty."

    if not isinstance(hourly_forecast, list):
        return [], "Hourly forecast must be a list of hourly readings."

    normalized: list[dict[str, Any]] = []
    for index, entry in enumerate(hourly_forecast):
        if not isinstance(entry, dict):
            return [], f"Forecast reading at index {index} is invalid."

        reading_time = entry.get("time")
        raw_temp = entry.get("temp_c")
        if raw_temp is None:
            raw_temp = entry.get("temperature_c")

        if reading_time is None or str(reading_time).strip() == "":
            return [], f"Forecast reading at index {index} is missing 'time'."
        if raw_temp is None or isinstance(raw_temp, bool):
            return [], f"Forecast reading at index {index} is missing temperature."

        try:
            temp_c = float(raw_temp)
        except (TypeError, ValueError):
            return [], (
                f"Forecast reading at index {index} has invalid temperature '{raw_temp}'."
            )

        if not math.isfinite(temp_c):
            return [], f"Forecast reading at index {index} has non-finite temperature."

        normalized.append(
            {
                "time": _format_timestamp(reading_time),
                "temp_c": temp_c,
            }
        )

    return normalized, None


def _find_crop_entry(
    data: dict[str, Any], crop_id: str
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Look up a crop in ``crops`` or ``coming_soon`` (case-insensitive)."""
    target = crop_id.strip().lower()
    for crop in data.get("crops", []):
        if str(crop.get("id", "")).strip().lower() == target:
            return crop, None
    for soon in data.get("coming_soon", []):
        if str(soon.get("id", "")).strip().lower() == target:
            return None, soon
    return None, None


def _evaluate_stage_threshold(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    yellow_margin_c: float,
    now: datetime | str | None = None,
) -> dict[str, Any]:
    """Evaluate frost risk using the ``stage_threshold`` rule (used for Wheat)."""
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    # 1. Check that growth stage is provided and exists for this crop.
    if not stage_id or not str(stage_id).strip():
        return _make_grey_result(
            missing_data_message="Growth stage is missing.",
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    target_stage = str(stage_id).strip().lower()
    stage = next(
        (
            s
            for s in crop.get("stages", [])
            if str(s.get("id", "")).strip().lower() == target_stage
        ),
        None,
    )
    if stage is None:
        return _make_grey_result(
            missing_data_message=(
                f"Stage '{stage_id}' is not valid for crop '{crop_name}'."
            ),
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    stage_name = stage.get("label_en") or stage.get("id")
    threshold_c = float(stage["threshold_c"])
    required_hours = int(crop.get("duration_hours", 2))

    # 2. Check forecast timestamp and freshness (must not be older than 12 hours).
    fetched_dt = _parse_datetime(forecast_fetched_at)
    if fetched_dt is None:
        return _make_grey_result(
            missing_data_message="Forecast fetched time is missing or invalid.",
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    age_hours = _hours_since_fetched(fetched_dt, now=now)
    if age_hours > MAX_FORECAST_AGE_HOURS:
        return _make_grey_result(
            missing_data_message=(
                f"Forecast is older than {MAX_FORECAST_AGE_HOURS} hours "
                f"({age_hours:.1f} hours old)."
            ),
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    # 3. Validate hourly forecast readings.
    readings, forecast_error = _parse_hourly_forecast(hourly_forecast)
    if forecast_error:
        return _make_grey_result(
            missing_data_message=forecast_error,
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    # 4. Scan hourly readings to find min temperature, danger hours, and longest streak.
    min_temp_c = min(r["temp_c"] for r in readings)
    danger_hours: list[dict[str, Any]] = []
    max_consecutive_danger = 0
    current_streak = 0

    for reading in readings:
        # Exactly equal to the threshold counts as at-or-below.
        if reading["temp_c"] <= threshold_c:
            danger_hours.append(reading)
            current_streak += 1
            if current_streak > max_consecutive_danger:
                max_consecutive_danger = current_streak
        else:
            current_streak = 0

    # 5. Decide risk status: Red -> Yellow -> Green.
    reasons: list[str] = [f"Minimum forecast temperature is {min_temp_c:.1f}°C."]

    if max_consecutive_danger >= required_hours:
        status = "red"
        reasons.append(
            f"Temperature stays at or below {threshold_c:.1f}°C for "
            f"{max_consecutive_danger} hours in a row ({required_hours} hours required)."
        )
        effect = stage.get("effect")
        if effect:
            reasons.append(f"{crop_name} ({stage_name}) risk: {effect}.")
    elif danger_hours:
        status = "yellow"
        reasons.append(
            f"Temperature reaches at or below {threshold_c:.1f}°C for "
            f"{max_consecutive_danger} consecutive hour(s), below the "
            f"{required_hours}-hour threshold duration."
        )
    elif min_temp_c <= threshold_c + yellow_margin_c:
        status = "yellow"
        reasons.append(
            f"Minimum temperature ({min_temp_c:.1f}°C) is within "
            f"{yellow_margin_c:g}°C above the {threshold_c:.1f}°C threshold."
        )
    else:
        status = "green"
        reasons.append(
            f"Forecast stays comfortably above the {threshold_c:.1f}°C threshold "
            f"for {crop_name} ({stage_name})."
        )

    return {
        "status": status,
        "min_temp_c": min_temp_c,
        "danger_hours": danger_hours,
        "threshold_c": threshold_c,
        "stage_name": stage_name,
        "crop_name": crop_name,
        "sources": sources,
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons,
        "missing_data_message": None,
    }


# Registry mapping rule_type -> evaluation function.
# New rule types (e.g. duration_rule, severity_ladder) can be registered here later.
RuleHandler = Callable[..., dict[str, Any]]
RULE_HANDLERS: dict[str, RuleHandler] = {
    "stage_threshold": _evaluate_stage_threshold,
}


def assess_frost_risk(
    crop_id: str | None,
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    *,
    now: datetime | str | None = None,
    thresholds_path: str | Path | None = None,
    thresholds_data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Assess tonight's frost risk for a crop and growth stage.

    Args:
        crop_id: Crop identifier (e.g. ``"wheat"``).
        stage_id: Growth stage identifier (e.g. ``"flowering"``).
        hourly_forecast: List of hourly readings, each with ``"time"`` and ``"temp_c"``.
        forecast_fetched_at: Timestamp when the forecast was fetched (ISO string or datetime).
        now: Optional reference current time (used to check 12-hour freshness in tests).
        thresholds_path: Optional override path to ``crop_thresholds.json``.
        thresholds_data: Optional preloaded thresholds dict.

    Returns:
        Dictionary with ``status``, ``min_temp_c``, ``danger_hours``,
        ``threshold_c``, ``stage_name``, ``crop_name``, ``sources``,
        ``forecast_fetched_at``, ``reasons``, and ``missing_data_message``.
    """
    if not crop_id or not str(crop_id).strip():
        return _make_grey_result(
            missing_data_message="Crop is missing.",
            forecast_fetched_at=forecast_fetched_at,
        )

    data = (
        thresholds_data
        if thresholds_data is not None
        else load_thresholds(thresholds_path)
    )
    yellow_margin_c = float(
        data.get("global_rules", {}).get("yellow_margin_c", DEFAULT_YELLOW_MARGIN_C)
    )

    crop, coming_soon_crop = _find_crop_entry(data, str(crop_id))

    if coming_soon_crop is not None:
        return _make_grey_result(
            missing_data_message="not enough validated data yet",
            crop_name=coming_soon_crop.get("name_en"),
            forecast_fetched_at=forecast_fetched_at,
        )

    if crop is None:
        return _make_grey_result(
            missing_data_message=f"Crop '{crop_id}' is not in the thresholds file.",
            forecast_fetched_at=forecast_fetched_at,
        )

    rule_type = crop.get("rule_type")
    handler = RULE_HANDLERS.get(rule_type)
    if handler is None:
        crop_name = crop.get("name_en") or crop.get("name")
        return _make_grey_result(
            missing_data_message="not enough validated data yet",
            crop_name=crop_name,
            sources=list(crop.get("sources", [])),
            forecast_fetched_at=forecast_fetched_at,
        )

    return handler(
        crop=crop,
        stage_id=stage_id,
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        yellow_margin_c=yellow_margin_c,
        now=now,
    )
