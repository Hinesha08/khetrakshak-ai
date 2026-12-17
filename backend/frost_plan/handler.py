"""AWS Lambda / local HTTP handler for KhetRakshak AI.

Connects the Open-Meteo forecast fetcher with the deterministic risk engine
and formats responses for API Gateway (with CORS headers).
"""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path
from typing import Any, Callable

from frost_plan.explain import explain_frost_risk
from frost_plan.forecast import (
    FORECAST_SOURCE_NAME,
    _validate_coordinates,
    fetch_hourly_forecast,
)
from frost_plan.risk_engine import (
    RULE_HANDLERS,
    _find_crop_entry,
    assess_frost_risk,
    load_thresholds,
    resolve_default_thresholds_path,
)

BASE_HEADERS = {
    "Content-Type": "application/json",
}

# Kept for backwards compatibility with any callers inspecting CORS_HEADERS.
CORS_HEADERS = {
    **BASE_HEADERS,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
}


def _handler_adds_cors() -> bool:
    """Return True unless HANDLER_ADDS_CORS is explicitly disabled (e.g. 'false')."""
    raw = os.environ.get("HANDLER_ADDS_CORS", "true").strip().lower()
    return raw not in {"false", "0", "no", "off"}


def _build_response_headers() -> dict[str, str]:
    """Build response headers without risking duplicate CORS headers on Lambda URLs."""
    headers = dict(BASE_HEADERS)
    if not _handler_adds_cors():
        return headers

    allowed_origin = os.environ.get("ALLOWED_ORIGIN", "").strip() or "*"
    headers["Access-Control-Allow-Origin"] = allowed_origin
    headers["Access-Control-Allow-Headers"] = "Content-Type,Authorization"
    headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"
    return headers


def _get_thresholds_path() -> Path:
    """Resolve the crop data file path from CROP_DATA_PATH or bundled default."""
    configured = os.environ.get("CROP_DATA_PATH", "").strip()
    return Path(configured) if configured else resolve_default_thresholds_path()


def _api_response(status_code: int, payload: Any) -> dict[str, Any]:
    """Build a Lambda Function URL / API Gateway proxy response dictionary."""
    body_text = "" if payload == "" else json.dumps(payload)
    return {
        "statusCode": status_code,
        "headers": _build_response_headers(),
        "body": body_text,
    }


def _get_http_method(event: dict[str, Any]) -> str:
    """Extract the HTTP method from API Gateway v1 or v2 events."""
    method = event.get("httpMethod")
    if not method:
        method = (
            event.get("requestContext", {})
            .get("http", {})
            .get("method", "")
        )
    return str(method).strip().upper()


def _parse_event_body(
    event: dict[str, Any] | None,
) -> tuple[dict[str, Any] | None, str | None]:
    """Parse JSON request body from an API Gateway event or local dictionary.

    Returns ``(body_dict, error_message)``.
    """
    if event is None:
        return {}, None

    if not isinstance(event, dict):
        return None, "Event must be a JSON object."

    if "body" not in event:
        # Local direct call where the caller passed the payload dict directly.
        return event, None

    raw_body = event["body"]
    if raw_body is None:
        query_params = event.get("queryStringParameters")
        return (dict(query_params) if isinstance(query_params, dict) else {}), None

    if isinstance(raw_body, dict):
        return raw_body, None

    if not isinstance(raw_body, str):
        return None, "Request body must be a JSON object or JSON string."

    if event.get("isBase64Encoded"):
        try:
            raw_body = base64.b64decode(raw_body).decode("utf-8")
        except (ValueError, UnicodeDecodeError):
            return None, "Request body is not valid base64 UTF-8."

    if raw_body.strip() == "":
        query_params = event.get("queryStringParameters")
        return (dict(query_params) if isinstance(query_params, dict) else {}), None

    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError:
        return None, "Request body is not valid JSON."

    if not isinstance(parsed, dict):
        return None, "Request body must be a JSON object."

    return parsed, None


def _build_crops_response(data: dict[str, Any]) -> dict[str, Any]:
    """Format crop dropdown metadata and coming-soon list from thresholds JSON."""
    crops_out: list[dict[str, Any]] = []
    for crop in data.get("crops", []):
        entry: dict[str, Any] = {
            "id": crop.get("id"),
            "name": crop.get("name_en") or crop.get("name"),
            "confidence": crop.get("confidence"),
            "enabled": crop.get("rule_type") in RULE_HANDLERS,
        }
        crop_stages = crop.get("stages") or crop.get("parts")
        if crop_stages is not None:
            entry["stages"] = [
                {
                    "id": stage.get("id"),
                    "label": stage.get("label_en") or stage.get("id"),
                    "needs_expert_review": bool(stage.get("needs_expert_review")),
                }
                for stage in crop_stages
            ]
        crops_out.append(entry)

    coming_soon_out = [
        {
            "id": item.get("id"),
            "name": item.get("name_en") or item.get("name") or item.get("id"),
            "status": item.get("status"),
        }
        for item in data.get("coming_soon", [])
    ]

    return {
        "crops": crops_out,
        "coming_soon": coming_soon_out,
        "disclaimer": data.get("global_rules", {}).get("disclaimer", ""),
    }


def _enrich_frost_plan_result(
    engine_result: dict[str, Any],
    *,
    hourly_readings: list[dict[str, Any]],
    data: dict[str, Any],
    language: str,
    forecast_source: str = FORECAST_SOURCE_NAME,
    explanation: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Add forecast metadata, hourly readings, disclaimer, explanation, and language."""
    global_rules = data.get("global_rules", {})
    enriched = dict(engine_result)
    enriched["forecast_source"] = forecast_source
    enriched["hourly_readings"] = hourly_readings
    enriched["disclaimer"] = global_rules.get("disclaimer", "")
    enriched["forecast_note"] = global_rules.get("forecast_note", "")
    enriched["language"] = language
    if explanation is not None:
        enriched["explanation"] = explanation
    return enriched


def _grey_response(
    *,
    message: str,
    data: dict[str, Any],
    language: str,
    crop_name: str | None = None,
    stage_name: str | None = None,
    threshold_c: float | None = None,
    sources: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Create a standard Grey frost_plan payload without calling the weather API."""
    base = {
        "status": "grey",
        "severe": False,
        "min_temp_c": None,
        "danger_hours": [],
        "threshold_c": threshold_c,
        "stage_name": stage_name,
        "crop_name": crop_name,
        "sources": sources if sources is not None else [],
        "forecast_fetched_at": None,
        "reasons": [message],
        "missing_data_message": message,
    }
    return _enrich_frost_plan_result(
        base,
        hourly_readings=[],
        data=data,
        language=language,
        explanation={"text": message, "ai": False},
    )


def _handle_frost_plan(
    body: dict[str, Any],
    *,
    data: dict[str, Any],
    forecast_fn: Callable[..., dict[str, Any]],
    bedrock_client: Any = None,
) -> dict[str, Any]:
    """Run the full frost_plan workflow: validate inputs -> fetch forecast -> engine."""
    crop_id = body.get("crop")
    stage_id = body.get("stage")
    latitude = body.get("latitude")
    longitude = body.get("longitude")
    language = str(body.get("language") or "en").strip() or "en"

    # 1. Validate crop and stage (if needed) before calling the external weather API.
    if not crop_id or not str(crop_id).strip():
        return _grey_response(
            message="Crop is missing.",
            data=data,
            language=language,
        )

    crop, coming_soon_crop = _find_crop_entry(data, str(crop_id))
    if coming_soon_crop is not None:
        return _grey_response(
            message="not enough validated data yet",
            data=data,
            language=language,
            crop_name=coming_soon_crop.get("name_en"),
        )

    if crop is None:
        return _grey_response(
            message=f"Crop '{crop_id}' is not in the thresholds file.",
            data=data,
            language=language,
        )

    crop_name = crop.get("name_en") or crop.get("name")
    sources = list(crop.get("sources", []))

    if crop.get("rule_type") not in RULE_HANDLERS:
        return _grey_response(
            message="not enough validated data yet",
            data=data,
            language=language,
            crop_name=crop_name,
            sources=sources,
        )

    # Check stage up front only for rule types that define stages or parts.
    stage_name: str | None = None
    threshold_c: float | None = None
    crop_stages = crop.get("stages") or crop.get("parts")
    if crop_stages:
        if not stage_id or not str(stage_id).strip():
            return _grey_response(
                message="Growth stage is missing.",
                data=data,
                language=language,
                crop_name=crop_name,
                sources=sources,
            )
        target_stage = str(stage_id).strip().lower()
        stage = next(
            (
                s
                for s in crop_stages
                if str(s.get("id", "")).strip().lower() == target_stage
            ),
            None,
        )
        if stage is None:
            return _grey_response(
                message=f"Stage '{stage_id}' is not valid for crop '{crop_name}'.",
                data=data,
                language=language,
                crop_name=crop_name,
                sources=sources,
            )
        stage_name = stage.get("label_en") or stage.get("id")
        if stage.get("needs_expert_review"):
            return _grey_response(
                message=(
                    f"Stage '{stage_name}' for {crop_name} needs expert review before assessment."
                ),
                data=data,
                language=language,
                crop_name=crop_name,
                stage_name=stage_name,
                sources=sources,
            )
        raw_thresh = stage.get("threshold_c", stage.get("kill10_c"))
        if raw_thresh is None and stage.get("rules"):
            damaging = [
                float(r["threshold_c"])
                for r in stage["rules"]
                if not str(r.get("effect", "")).strip().lower().startswith("no ")
            ]
            if damaging:
                raw_thresh = max(damaging)
        threshold_c = float(raw_thresh) if raw_thresh is not None else None

    # 2. Validate location before calling Open-Meteo.
    if latitude is None or longitude is None or str(latitude).strip() == "" or str(longitude).strip() == "":
        return _grey_response(
            message="Location (latitude and longitude) is missing.",
            data=data,
            language=language,
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
        )

    if _validate_coordinates(latitude, longitude) is None:
        return _grey_response(
            message="Location coordinates (latitude and longitude) are invalid.",
            data=data,
            language=language,
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
        )

    # 3. Fetch the 24-hour forecast from Open-Meteo (or injected test fake).
    forecast = forecast_fn(latitude, longitude)
    if not isinstance(forecast, dict) or not forecast.get("ok"):
        error_msg = (
            forecast.get("error")
            if isinstance(forecast, dict) and forecast.get("error")
            else "Could not fetch hourly weather forecast."
        )
        return _grey_response(
            message=error_msg,
            data=data,
            language=language,
            crop_name=crop_name,
            stage_name=stage_name,
            threshold_c=threshold_c,
            sources=sources,
        )

    readings = list(forecast.get("readings", []))
    fetched_at = forecast.get("forecast_fetched_at")
    forecast_source = str(forecast.get("source") or FORECAST_SOURCE_NAME)

    # 4. Run the deterministic risk engine (code decides the risk color).
    engine_result = assess_frost_risk(
        crop_id=crop_id,
        stage_id=stage_id,
        hourly_forecast=readings,
        forecast_fetched_at=fetched_at,
        thresholds_data=data,
    )

    # 5. Ask Bedrock (or template fallback) to explain the engine's facts only.
    location_label = body.get("district") or body.get("location") or f"{latitude}, {longitude}"
    explanation = explain_frost_risk(
        engine_result,
        language=language,
        location=str(location_label),
        client=bedrock_client,
    )

    return _enrich_frost_plan_result(
        engine_result,
        hourly_readings=readings,
        data=data,
        language=language,
        forecast_source=forecast_source,
        explanation=explanation,
    )


def lambda_handler(
    event: dict[str, Any] | None,
    context: Any = None,
    *,
    forecast_fn: Callable[..., dict[str, Any]] | None = None,
    bedrock_client: Any = None,
) -> dict[str, Any]:
    """Handle API Gateway requests for crop metadata and frost risk plans."""
    if isinstance(event, dict) and _get_http_method(event) == "OPTIONS":
        return _api_response(200, "")

    body, parse_error = _parse_event_body(event)
    if parse_error is not None or body is None:
        return _api_response(400, {"error": parse_error or "Invalid JSON body."})

    data = load_thresholds(_get_thresholds_path())
    action = str(body.get("action") or "frost_plan").strip().lower()

    if action == "crops":
        return _api_response(200, _build_crops_response(data))

    active_forecast_fn = forecast_fn or fetch_hourly_forecast
    result = _handle_frost_plan(
        body,
        data=data,
        forecast_fn=active_forecast_fn,
        bedrock_client=bedrock_client,
    )
    return _api_response(200, result)
