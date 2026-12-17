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

def resolve_default_thresholds_path(module_file: str | Path | None = None) -> Path:
    """Find crop_thresholds.json in either Lambda (/var/task/data) or local repo layout."""
    here = Path(module_file).resolve() if module_file else Path(__file__).resolve()
    candidates = [
        here.parent / "data" / "crop_thresholds.json",
        here.parents[1] / "data" / "crop_thresholds.json",
        here.parents[2] / "data" / "crop_thresholds.json",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return candidates[-1]


# Default path to the sourced thresholds file (works both locally and in Lambda zip).
DEFAULT_THRESHOLDS_PATH = resolve_default_thresholds_path()

# Forecasts older than 12 hours are treated as stale (Grey).
MAX_FORECAST_AGE_HOURS = 12

# Default fallback margin if global_rules.yellow_margin_c is absent.
DEFAULT_YELLOW_MARGIN_C = 2.0


def load_thresholds(
    thresholds_path: str | Path | None = None,
) -> dict[str, Any]:
    """Load crop threshold data from JSON."""
    path = Path(thresholds_path) if thresholds_path else resolve_default_thresholds_path()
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
        "severe": False,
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


def _validate_forecast(
    *,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    now: datetime | str | None,
    crop_name: str | None,
    stage_name: str | None,
    threshold_c: float | None,
    sources: list[dict[str, str]],
) -> tuple[list[dict[str, Any]] | None, dict[str, Any] | None]:
    """Validate forecast timestamp freshness and hourly readings.

    Returns ``(readings, None)`` when valid, or ``(None, grey_result)`` when
    data is missing, invalid, or older than 12 hours.
    """
    fetched_dt = _parse_datetime(forecast_fetched_at)
    if fetched_dt is None:
        return None, _make_grey_result(
            missing_data_message="Forecast fetched time is missing or invalid.",
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    age_hours = _hours_since_fetched(fetched_dt, now=now)
    if age_hours > MAX_FORECAST_AGE_HOURS:
        return None, _make_grey_result(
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

    readings, forecast_error = _parse_hourly_forecast(hourly_forecast)
    if forecast_error:
        return None, _make_grey_result(
            missing_data_message=forecast_error,
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    return readings, None


def _resolve_stage(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    forecast_fetched_at: datetime | str | None,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Find a stage/part in ``crop`` or return Grey if missing, invalid, or unreviewed."""
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    if not stage_id or not str(stage_id).strip():
        return None, _make_grey_result(
            missing_data_message="Growth stage is missing.",
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    target_stage = str(stage_id).strip().lower()
    entries = crop.get("stages") or crop.get("parts") or []
    stage = next(
        (
            s
            for s in entries
            if str(s.get("id", "")).strip().lower() == target_stage
        ),
        None,
    )
    if stage is None:
        return None, _make_grey_result(
            missing_data_message=(
                f"Stage '{stage_id}' is not valid for crop '{crop_name}'."
            ),
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    if stage.get("needs_expert_review"):
        stage_name = stage.get("label_en") or stage.get("id")
        return None, _make_grey_result(
            missing_data_message=(
                f"Stage '{stage_name}' for {crop_name} needs expert review before assessment."
            ),
            crop_name=crop_name,
            stage_name=stage_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    return stage, None


def _scan_threshold_hours(
    readings: list[dict[str, Any]],
    threshold_c: float,
    *,
    inclusive: bool = True,
) -> tuple[list[dict[str, Any]], int]:
    """Collect readings meeting a temperature threshold and longest consecutive streak."""
    matching: list[dict[str, Any]] = []
    max_streak = 0
    current_streak = 0

    for reading in readings:
        temp_c = reading["temp_c"]
        hit = temp_c <= threshold_c if inclusive else temp_c < threshold_c
        if hit:
            matching.append(reading)
            current_streak += 1
            if current_streak > max_streak:
                max_streak = current_streak
        else:
            current_streak = 0

    return matching, max_streak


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

    stage, grey_result = _resolve_stage(
        crop=crop, stage_id=stage_id, forecast_fetched_at=forecast_fetched_at
    )
    if grey_result is not None:
        return grey_result

    stage_name = stage.get("label_en") or stage.get("id")
    threshold_c = float(stage["threshold_c"])
    required_hours = max(1, math.ceil(float(crop.get("duration_hours", 2))))

    readings, grey_result = _validate_forecast(
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        now=now,
        crop_name=crop_name,
        stage_name=stage_name,
        threshold_c=threshold_c,
        sources=sources,
    )
    if grey_result is not None:
        return grey_result

    min_temp_c = min(r["temp_c"] for r in readings)
    danger_hours, max_consecutive_danger = _scan_threshold_hours(
        readings, threshold_c, inclusive=True
    )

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
        "severe": False,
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


def _evaluate_stage_threshold_bud_kill(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    yellow_margin_c: float,
    now: datetime | str | None = None,
) -> dict[str, Any]:
    """Evaluate frost risk using ``stage_threshold_bud_kill`` (used for Apple)."""
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    stage, grey_result = _resolve_stage(
        crop=crop, stage_id=stage_id, forecast_fetched_at=forecast_fetched_at
    )
    if grey_result is not None:
        return grey_result

    stage_name = stage.get("label_en") or stage.get("id")
    kill10_c = float(stage["kill10_c"])
    kill90_c = float(stage["kill90_c"])
    # Duration in data is 0.5 hours; each 1-hour reading is >= 0.5h, so 1 reading suffices.
    required_hours = max(1, math.ceil(float(crop.get("duration_hours", 0.5))))

    readings, grey_result = _validate_forecast(
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        now=now,
        crop_name=crop_name,
        stage_name=stage_name,
        threshold_c=kill10_c,
        sources=sources,
    )
    if grey_result is not None:
        return grey_result

    min_temp_c = min(r["temp_c"] for r in readings)
    danger_hours, max_consecutive_danger = _scan_threshold_hours(
        readings, kill10_c, inclusive=True
    )
    is_severe = min_temp_c <= kill90_c

    reasons: list[str] = [f"Minimum forecast temperature is {min_temp_c:.1f}°C."]

    if max_consecutive_danger >= required_hours:
        status = "red"
        reasons.append(
            f"Temperature reaches or falls below the 10% bud-kill threshold "
            f"({kill10_c:.1f}°C) for {len(danger_hours)} hour(s)."
        )
        if is_severe:
            reasons.append(
                f"Severe frost risk: temperature reaches or falls below the "
                f"90% bud-kill threshold ({kill90_c:.1f}°C)."
            )
    elif min_temp_c <= kill10_c + yellow_margin_c:
        status = "yellow"
        reasons.append(
            f"Minimum temperature ({min_temp_c:.1f}°C) is within "
            f"{yellow_margin_c:g}°C above the {kill10_c:.1f}°C (10% bud-kill) threshold."
        )
    else:
        status = "green"
        reasons.append(
            f"Forecast stays comfortably above the {kill10_c:.1f}°C threshold "
            f"for {crop_name} ({stage_name})."
        )

    season_note = crop.get("season_note")
    if season_note:
        reasons.append(season_note)

    return {
        "status": status,
        "severe": is_severe,
        "min_temp_c": min_temp_c,
        "danger_hours": danger_hours,
        "threshold_c": kill10_c,
        "stage_name": stage_name,
        "crop_name": crop_name,
        "sources": sources,
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons,
        "missing_data_message": None,
    }


def _evaluate_duration_rule(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    yellow_margin_c: float,
    now: datetime | str | None = None,
) -> dict[str, Any]:
    """Evaluate frost risk using ``duration_rule`` (used for Potato).

    Does not require a growth stage.
    """
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))
    rules = crop.get("rules", [])
    if not rules:
        return _make_grey_result(
            missing_data_message="not enough validated data yet",
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    # Default reference threshold is the highest warning threshold among the rules.
    default_threshold_c = max(float(rule["threshold_c"]) for rule in rules)

    readings, grey_result = _validate_forecast(
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        now=now,
        crop_name=crop_name,
        stage_name=None,
        threshold_c=default_threshold_c,
        sources=sources,
    )
    if grey_result is not None:
        return grey_result

    min_temp_c = min(r["temp_c"] for r in readings)

    # Evaluate each duration rule from data/crop_thresholds.json.
    rule_results: list[dict[str, Any]] = []
    for rule in rules:
        rule_threshold = float(rule["threshold_c"])
        required_hours = max(1, int(rule.get("min_hours", 1)))
        matching, max_streak = _scan_threshold_hours(
            readings, rule_threshold, inclusive=False
        )
        rule_results.append(
            {
                "rule": rule,
                "threshold_c": rule_threshold,
                "required_hours": required_hours,
                "matching": matching,
                "max_streak": max_streak,
                "triggered_red": max_streak >= required_hours,
                "triggered_short": len(matching) > 0 and max_streak < required_hours,
                "within_margin": min_temp_c <= rule_threshold + yellow_margin_c,
            }
        )

    red_matches = [item for item in rule_results if item["triggered_red"]]
    short_matches = [item for item in rule_results if item["triggered_short"]]
    margin_matches = [item for item in rule_results if item["within_margin"]]

    reasons: list[str] = [f"Minimum forecast temperature is {min_temp_c:.1f}°C."]

    if red_matches:
        status = "red"
        # Pick the primary triggered rule (first in file order) for threshold_c and danger_hours.
        primary = red_matches[0]
        threshold_c = primary["threshold_c"]
        danger_hours = primary["matching"]
        for item in red_matches:
            rule = item["rule"]
            if int(rule.get("min_hours", 0)) == 0:
                reasons.append(
                    f"Temperature drops below {item['threshold_c']:g}°C "
                    f"({rule.get('effect', 'damage risk')})."
                )
            else:
                reasons.append(
                    f"Temperature stays below {item['threshold_c']:g}°C for "
                    f"{item['max_streak']} hours in a row "
                    f"({item['required_hours']} hours required; "
                    f"{rule.get('effect', 'damage risk')})."
                )
    elif short_matches:
        status = "yellow"
        primary = short_matches[0]
        threshold_c = primary["threshold_c"]
        danger_hours = primary["matching"]
        reasons.append(
            f"Temperature drops below {threshold_c:g}°C for "
            f"{primary['max_streak']} consecutive hour(s), fewer than the "
            f"{primary['required_hours']} hours required for severe risk."
        )
    elif margin_matches:
        status = "yellow"
        # Report the highest threshold whose yellow margin was entered.
        primary = max(margin_matches, key=lambda item: item["threshold_c"])
        threshold_c = primary["threshold_c"]
        danger_hours = []
        reasons.append(
            f"Minimum temperature ({min_temp_c:.1f}°C) is within "
            f"{yellow_margin_c:g}°C above the {threshold_c:g}°C threshold."
        )
    else:
        status = "green"
        threshold_c = default_threshold_c
        danger_hours = []
        reasons.append(
            f"Forecast stays comfortably above {threshold_c:g}°C for {crop_name}."
        )

    return {
        "status": status,
        "severe": False,
        "min_temp_c": min_temp_c,
        "danger_hours": danger_hours,
        "threshold_c": threshold_c,
        "stage_name": None,
        "crop_name": crop_name,
        "sources": sources,
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons,
        "missing_data_message": None,
    }


def _evaluate_duration_by_plant_part(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    yellow_margin_c: float,
    now: datetime | str | None = None,
) -> dict[str, Any]:
    """Evaluate frost risk using ``duration_by_plant_part`` (used for Citrus)."""
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    part, grey_result = _resolve_stage(
        crop=crop, stage_id=stage_id, forecast_fetched_at=forecast_fetched_at
    )
    if grey_result is not None:
        return grey_result

    part_source = part.get("source")
    if isinstance(part_source, dict) and part_source.get("url"):
        if all(s.get("url") != part_source["url"] for s in sources):
            sources.insert(0, part_source)

    stage_name = part.get("label_en") or part.get("id")
    rules = part.get("rules", [])
    damaging_rules = [
        r
        for r in rules
        if not str(r.get("effect", "")).strip().lower().startswith("no ")
    ]
    if not damaging_rules:
        return _make_grey_result(
            missing_data_message=(
                f"Stage '{stage_name}' for {crop_name} needs expert review before assessment."
            ),
            crop_name=crop_name,
            stage_name=stage_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    primary_threshold_c = max(float(r["threshold_c"]) for r in damaging_rules)

    readings, grey_result = _validate_forecast(
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        now=now,
        crop_name=crop_name,
        stage_name=stage_name,
        threshold_c=primary_threshold_c,
        sources=sources,
    )
    if grey_result is not None:
        return grey_result

    min_temp_c = min(r["temp_c"] for r in readings)
    danger_hours, max_primary_streak = _scan_threshold_hours(
        readings, primary_threshold_c, inclusive=True
    )

    triggered_rules: list[dict[str, Any]] = []
    for rule in damaging_rules:
        rule_threshold = float(rule["threshold_c"])
        req_hours = max(1, math.ceil(float(rule.get("hours", 1))))
        matching, streak = _scan_threshold_hours(readings, rule_threshold, inclusive=True)
        if streak >= req_hours:
            triggered_rules.append(
                {
                    "rule": rule,
                    "threshold_c": rule_threshold,
                    "req_hours": req_hours,
                    "streak": streak,
                    "matching": matching,
                }
            )

    min_req_hours = min(
        max(1, math.ceil(float(r.get("hours", 1)))) for r in damaging_rules
    )
    reasons: list[str] = [f"Minimum forecast temperature is {min_temp_c:.1f}°C."]

    if triggered_rules:
        status = "red"
        # Pick the most severe triggered rule (lowest threshold, then longest duration).
        worst = min(
            triggered_rules,
            key=lambda item: (item["threshold_c"], -item["req_hours"]),
        )
        effect = worst["rule"].get("effect") or "Freeze injury risk"
        reasons.append(
            f"Temperature stays at or below {worst['threshold_c']:.1f}°C for "
            f"{worst['streak']} hour(s) ({worst['req_hours']} hour(s) threshold): {effect}."
        )
    elif danger_hours:
        status = "yellow"
        reasons.append(
            f"Temperature drops at or below {primary_threshold_c:.1f}°C for "
            f"{max_primary_streak} consecutive hour(s), shorter than the "
            f"{min_req_hours}-hour damage threshold."
        )
    elif min_temp_c <= primary_threshold_c + yellow_margin_c:
        status = "yellow"
        reasons.append(
            f"Minimum temperature ({min_temp_c:.1f}°C) is within "
            f"{yellow_margin_c:g}°C above the {primary_threshold_c:.1f}°C threshold."
        )
    else:
        status = "green"
        reasons.append(
            f"Forecast stays comfortably above {primary_threshold_c:.1f}°C "
            f"for {crop_name} ({stage_name})."
        )

    return {
        "status": status,
        "severe": False,
        "min_temp_c": min_temp_c,
        "danger_hours": danger_hours,
        "threshold_c": primary_threshold_c,
        "stage_name": stage_name,
        "crop_name": crop_name,
        "sources": sources,
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons,
        "missing_data_message": None,
    }


def _evaluate_severity_ladder(
    *,
    crop: dict[str, Any],
    stage_id: str | None,
    hourly_forecast: list[dict[str, Any]] | None,
    forecast_fetched_at: datetime | str | None,
    yellow_margin_c: float,
    now: datetime | str | None = None,
) -> dict[str, Any]:
    """Evaluate frost risk using ``severity_ladder`` (used for Sugarcane)."""
    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    levels = crop.get("levels", [])
    if not levels:
        return _make_grey_result(
            missing_data_message="not enough validated data yet",
            crop_name=crop_name,
            sources=sources,
            forecast_fetched_at=forecast_fetched_at,
        )

    # Sugarcane is not stage-wise, but reject any unreviewed stage if supplied.
    if stage_id and str(stage_id).strip():
        entries = crop.get("stages") or crop.get("parts") or []
        matched = next(
            (
                s
                for s in entries
                if str(s.get("id", "")).strip().lower() == str(stage_id).strip().lower()
            ),
            None,
        )
        if matched and matched.get("needs_expert_review"):
            stage_name = matched.get("label_en") or matched.get("id")
            return _make_grey_result(
                missing_data_message=(
                    f"Stage '{stage_name}' for {crop_name} needs expert review before assessment."
                ),
                crop_name=crop_name,
                stage_name=stage_name,
                sources=sources,
                forecast_fetched_at=forecast_fetched_at,
            )

    # Sort levels from coldest (most severe) to mildest.
    sorted_levels = sorted(levels, key=lambda lvl: float(lvl["max_c"]))
    mildest_max_c = float(sorted_levels[-1]["max_c"])
    red_levels = [lvl for lvl in sorted_levels if str(lvl.get("color", "")).lower() == "red"]
    red_entry_c = max(float(lvl["max_c"]) for lvl in red_levels) if red_levels else mildest_max_c

    readings, grey_result = _validate_forecast(
        hourly_forecast=hourly_forecast,
        forecast_fetched_at=forecast_fetched_at,
        now=now,
        crop_name=crop_name,
        stage_name=None,
        threshold_c=mildest_max_c,
        sources=sources,
    )
    if grey_result is not None:
        return grey_result

    min_temp_c = min(r["temp_c"] for r in readings)

    # Pick the matching severity level; gaps between levels map to the higher severity.
    picked_level: dict[str, Any] | None = None
    for idx, lvl in enumerate(sorted_levels):
        upper = float(lvl["max_c"])
        # If there is a gap above this level up to the next milder level's min_c,
        # treat temperatures in that gap as this higher severity for safety.
        if idx + 1 < len(sorted_levels):
            next_min = float(sorted_levels[idx + 1]["min_c"])
            if min_temp_c < next_min:
                picked_level = lvl
                break
        if min_temp_c <= upper:
            picked_level = lvl
            break

    reasons: list[str] = [f"Minimum forecast temperature is {min_temp_c:.1f}°C."]

    if picked_level is not None:
        status = str(picked_level.get("color", "red")).lower()
        threshold_c = red_entry_c if status == "red" else mildest_max_c
        danger_hours, _ = _scan_threshold_hours(readings, threshold_c, inclusive=True)
        reasons.append(
            f"Frost severity level '{picked_level.get('id')}': "
            f"{picked_level.get('effect', 'cold injury risk')}."
        )
    elif min_temp_c <= mildest_max_c + yellow_margin_c:
        status = "yellow"
        threshold_c = mildest_max_c
        danger_hours = []
        reasons.append(
            f"Minimum temperature ({min_temp_c:.1f}°C) is within "
            f"{yellow_margin_c:g}°C above the {mildest_max_c:.1f}°C frost threshold."
        )
    else:
        status = "green"
        threshold_c = mildest_max_c
        danger_hours = []
        reasons.append(
            f"Forecast stays comfortably above {mildest_max_c:.1f}°C for {crop_name}."
        )

    return {
        "status": status,
        "severe": False,
        "min_temp_c": min_temp_c,
        "danger_hours": danger_hours,
        "threshold_c": threshold_c,
        "stage_name": None,
        "crop_name": crop_name,
        "sources": sources,
        "forecast_fetched_at": _format_timestamp(forecast_fetched_at),
        "reasons": reasons,
        "missing_data_message": None,
    }


# Registry mapping rule_type -> evaluation function.
# New rule types (e.g. category_guidance) can be added here later.
RuleHandler = Callable[..., dict[str, Any]]
RULE_HANDLERS: dict[str, RuleHandler] = {
    "stage_threshold": _evaluate_stage_threshold,
    "stage_threshold_bud_kill": _evaluate_stage_threshold_bud_kill,
    "duration_rule": _evaluate_duration_rule,
    "duration_by_plant_part": _evaluate_duration_by_plant_part,
    "severity_ladder": _evaluate_severity_ladder,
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
        crop_id: Crop identifier (e.g. ``"wheat"``, ``"apple"``, ``"potato"``).
        stage_id: Growth stage identifier (optional for crops like ``"potato"``).
        hourly_forecast: List of hourly readings, each with ``"time"`` and ``"temp_c"``.
        forecast_fetched_at: Timestamp when the forecast was fetched (ISO string or datetime).
        now: Optional reference current time (used to check 12-hour freshness in tests).
        thresholds_path: Optional override path to ``crop_thresholds.json``.
        thresholds_data: Optional preloaded thresholds dict.

    Returns:
        Dictionary with ``status``, ``severe``, ``min_temp_c``, ``danger_hours``,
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
