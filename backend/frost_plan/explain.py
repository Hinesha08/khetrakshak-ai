"""Amazon Bedrock explanation helper for KhetRakshak AI.

Golden rule: CODE decides the risk color (Red / Yellow / Green / Grey).
This module only turns facts already computed by the risk engine into
a short, plain-language explanation for the farmer. It never decides or
changes the risk color, and falls back to a safe template when Bedrock is
unconfigured, unavailable, or times out.
"""

from __future__ import annotations

import logging
import os
from typing import Any

logger = logging.getLogger(__name__)

DEFAULT_AWS_REGION = "ap-south-1"
DEFAULT_MAX_TOKENS = 250

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi",
    "mr": "Marathi",
}

# In-memory cache keyed by (facts + language + model_id) across warm Lambda invocations.
_EXPLANATION_CACHE: dict[tuple[Any, ...], dict[str, Any]] = {}


def clear_explanation_cache() -> None:
    """Clear the in-memory explanation cache (useful for tests)."""
    _EXPLANATION_CACHE.clear()


def _normalize_language(language: str | None) -> str:
    code = str(language or "en").strip().lower()
    return code if code in LANGUAGE_NAMES else "en"


def _build_cache_key(
    engine_result: dict[str, Any],
    language: str,
    location: str | None,
    model_id: str,
) -> tuple[Any, ...]:
    danger_times = tuple(
        str(item.get("time", "")) for item in (engine_result.get("danger_hours") or [])
    )
    return (
        model_id,
        language,
        str(location or ""),
        engine_result.get("status"),
        engine_result.get("severe"),
        engine_result.get("crop_name"),
        engine_result.get("stage_name"),
        engine_result.get("min_temp_c"),
        engine_result.get("threshold_c"),
        danger_times,
        engine_result.get("forecast_fetched_at"),
    )


def _build_prompts(
    engine_result: dict[str, Any],
    language: str,
    location: str | None,
) -> tuple[str, str]:
    """Build strict grounded prompts for Amazon Bedrock Converse API."""
    lang_name = LANGUAGE_NAMES[language]
    status = str(engine_result.get("status") or "grey").upper()
    crop_name = engine_result.get("crop_name") or "Unknown crop"
    stage_name = engine_result.get("stage_name") or "Not applicable"
    min_temp_c = engine_result.get("min_temp_c")
    threshold_c = engine_result.get("threshold_c")
    danger_hours = engine_result.get("danger_hours") or []
    fetched_at = engine_result.get("forecast_fetched_at") or "Unknown"
    severe = bool(engine_result.get("severe"))

    system_prompt = (
        "You are a helpful farm advisor for KhetRakshak AI. "
        "Explain the frost forecast in simple, everyday words for a farmer.\n"
        "Strict rules:\n"
        "1. Use ONLY the facts given below. Do NOT invent any numbers, temperatures, or times.\n"
        "2. Do NOT change, override, or question the risk color.\n"
        "3. Do NOT give medical or chemical advice (no pesticides, sprays, or medicines).\n"
        "4. Keep the entire reply under 80 words.\n"
        "5. Give 2 or 3 practical actions for tonight (such as light evening irrigation, "
        "covering young plants/nurseries, or checking low-lying parts of the field).\n"
        f"6. Write only in {lang_name}."
    )

    danger_summary = (
        f"{len(danger_hours)} hour(s) "
        + ", ".join(
            f"{h.get('time')} ({h.get('temp_c')} C)" for h in danger_hours[:6]
        )
        if danger_hours
        else "0 hours"
    )

    user_prompt = (
        "Facts from the frost risk engine:\n"
        f"- Risk color: {status}\n"
        f"- Severe flag: {'Yes' if severe else 'No'}\n"
        f"- Crop: {crop_name}\n"
        f"- Growth stage: {stage_name}\n"
        f"- Location: {location or 'Farmer field'}\n"
        f"- Minimum forecast temperature: {min_temp_c} C\n"
        f"- Crop danger threshold: {threshold_c} C\n"
        f"- Danger hours duration: {danger_summary}\n"
        f"- Forecast fetched time: {fetched_at}\n"
        f"Respond in {lang_name} in under 80 words with 2 or 3 practical actions for tonight."
    )
    return system_prompt, user_prompt


def _template_explanation(
    engine_result: dict[str, Any],
    language: str,
) -> str:
    """Build a deterministic farmer-friendly explanation from the engine facts."""
    status = str(engine_result.get("status") or "grey").lower()
    crop = engine_result.get("crop_name") or "your crop"
    stage = engine_result.get("stage_name")
    min_temp = engine_result.get("min_temp_c")
    threshold = engine_result.get("threshold_c")
    danger_count = len(engine_result.get("danger_hours") or [])

    if language == "hi":
        crop_label = f"{crop} ({stage})" if stage else crop
        if status == "red":
            return (
                f"{crop_label} के लिए आज रात पाले का ज़्यादा खतरा है। तापमान {min_temp}°C तक गिर सकता है "
                f"(सीमा {threshold}°C, खतरे के {danger_count} घंटे)। "
                "1) शाम को हल्की सिंचाई करें ताकि ज़मीन में गर्माहट रहे। "
                "2) छोटे पौधों या किनारे की फसलों को पुआल या चादर से ढकें। "
                "3) भोर से पहले निचले खेत की जांच करें।"
            )
        if status == "yellow":
            return (
                f"{crop_label} के लिए तापमान {min_temp}°C तक जा सकता है, जो {threshold}°C की सीमा के पास है। "
                "1) खेत में हल्की नमी बनाए रखें। "
                "2) निचले हिस्सों में ठंड पर नज़र रखें और ज़रूरत हो तो किनारे पर सूखी घास/पुआल से ढकें। "
                "3) सुबह से पहले मौसम दोबारा जांचें।"
            )
        return (
            f"{crop_label} आज रात सुरक्षित है। न्यूनतम तापमान {min_temp}°C रहेगा, जो {threshold}°C सीमा से ऊपर है। "
            "1) अभी किसी पाला बचाव उपाय की ज़रूरत नहीं है। "
            "2) खेत की सामान्य देखभाल जारी रखें और कल फिर तापमान जांचें।"
        )

    if language == "mr":
        crop_label = f"{crop} ({stage})" if stage else crop
        if status == "red":
            return (
                f"{crop_label} साठी आज रात्री थंडीचा मोठा धोका आहे. तापमान {min_temp}°C पर्यंत खाली जाऊ शकते "
                f"(मर्यादा {threshold}°C, धोक्याचे {danger_count} तास). "
                "1) संध्याकाळी हलके पाणी द्या म्हणजे जमिनीत उब राहील. "
                "2) लहान रोपे किंवा कडेचे पीक पेंढा किंवा कापडाने झाका. "
                "3) पहाटेपूर्वी सखल भागातील शेताची तपासणी करा."
            )
        if status == "yellow":
            return (
                f"{crop_label} साठी तापमान {min_temp}°C पर्यंत येऊ शकते, जे {threshold}°C मर्यादेजवळ आहे. "
                "1) शेतात हलकी ओलसरपणा टिकवून ठेवा. "
                "2) सखल भागात थंडीवर लक्ष ठेवा आणि गरज असल्यास पेंढ्याचे आच्छादन करा. "
                "3) पहाटेपूर्वी हवामान पुन्हा तपासा."
            )
        return (
            f"{crop_label} आज रात्री सुरक्षित आहे. किमान तापमान {min_temp}°C राहील, जे {threshold}°C मर्यादेपेक्षा वर आहे. "
            "1) आज रात्री पाला बचावाच्या खास उपायांची गरज नाही. "
            "2) नेहमीची काळजी घ्या आणि उद्या संध्याकाळी पुन्हा तपासा."
        )

    # English default
    crop_label = f"{crop} ({stage})" if stage else crop
    if status == "red":
        return (
            f"High frost risk for {crop_label} tonight: minimum {min_temp}°C vs {threshold}°C limit "
            f"({danger_count} danger hour(s)). "
            "1) Give light evening irrigation if water is available to keep soil warm. "
            "2) Cover young plants or edges with dry straw or cloth. "
            "3) Check low-lying field corners before sunrise."
        )
    if status == "yellow":
        return (
            f"Watch closely for {crop_label} tonight: minimum {min_temp}°C is near the {threshold}°C limit. "
            "1) Keep light soil moisture if possible. "
            "2) Keep straw or covers ready for low-lying patches. "
            "3) Re-check tonight's temperature before dawn."
        )
    return (
        f"{crop_label} looks safe tonight: minimum {min_temp}°C stays above the {threshold}°C limit. "
        "1) No frost protection action is needed tonight. "
        "2) Continue normal field care and check again tomorrow evening."
    )


def _create_bedrock_client(region_name: str) -> Any | None:
    """Lazily create a Bedrock Runtime client using boto3 (present in Lambda)."""
    try:
        import boto3  # type: ignore[import-not-found]
    except ImportError:
        return None

    client_kwargs: dict[str, Any] = {"region_name": region_name}
    try:
        from botocore.config import Config  # type: ignore[import-not-found]

        client_kwargs["config"] = Config(connect_timeout=5, read_timeout=8)
    except ImportError:
        pass

    return boto3.client("bedrock-runtime", **client_kwargs)


def _extract_converse_text(response: dict[str, Any]) -> str:
    """Extract plain text from a Bedrock Converse API response."""
    blocks = (
        response.get("output", {})
        .get("message", {})
        .get("content", [])
    )
    parts = [
        str(block.get("text", "")).strip()
        for block in blocks
        if isinstance(block, dict) and block.get("text")
    ]
    return " ".join(part for part in parts if part).strip()


def explain_frost_risk(
    engine_result: dict[str, Any],
    *,
    language: str | None = "en",
    location: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    """Return a short farmer explanation for ``engine_result``.

    Never calls Bedrock for Grey results. Falls back to a deterministic code
    template (``"ai": False``) if ``BEDROCK_MODEL_ID`` is missing or if Bedrock
    errors or times out.
    """
    lang = _normalize_language(language)
    status = str(engine_result.get("status") or "grey").lower()

    if status == "grey":
        return {
            "text": engine_result.get("missing_data_message")
            or "Not enough data to assess tonight's frost risk.",
            "ai": False,
        }

    model_id = os.environ.get("BEDROCK_MODEL_ID", "").strip()
    cache_key = _build_cache_key(engine_result, lang, location, model_id)
    if cache_key in _EXPLANATION_CACHE:
        return dict(_EXPLANATION_CACHE[cache_key])

    if not model_id:
        return {"text": _template_explanation(engine_result, lang), "ai": False}

    region_name = os.environ.get("AWS_REGION", "").strip() or DEFAULT_AWS_REGION
    bedrock_client = client if client is not None else _create_bedrock_client(region_name)
    if bedrock_client is None:
        return {"text": _template_explanation(engine_result, lang), "ai": False}

    system_prompt, user_prompt = _build_prompts(engine_result, lang, location)

    try:
        response = bedrock_client.converse(
            modelId=model_id,
            system=[{"text": system_prompt}],
            messages=[{"role": "user", "content": [{"text": user_prompt}]}],
            inferenceConfig={"maxTokens": DEFAULT_MAX_TOKENS, "temperature": 0.2},
        )
        ai_text = _extract_converse_text(response)
        if not ai_text:
            raise ValueError("Empty response from Bedrock Converse API")
    except Exception as exc:
        logger.warning("Bedrock explanation failed (%s): %s", type(exc).__name__, exc)
        return {"text": _template_explanation(engine_result, lang), "ai": False}

    result = {"text": ai_text, "ai": True}
    _EXPLANATION_CACHE[cache_key] = dict(result)
    return result
