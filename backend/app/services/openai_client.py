import json
import logging
from typing import Any

from app.config import get_settings
from app.openai_prompts import (
    ANOMALY_SYSTEM,
    DYNAMIC_PRICING_SYSTEM,
    SMART_MATCH_SYSTEM,
    format_anomaly_user,
    format_dynamic_pricing_user,
    format_smart_match_user,
)

logger = logging.getLogger(__name__)


async def _chat_json(system: str, user: str) -> dict[str, Any]:
    settings = get_settings()
    if not settings.openai_api_key:
        raise RuntimeError("OPENAI_API_KEY not configured")

    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    resp = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=0.3,
        response_format={"type": "json_object"},
    )
    content = resp.choices[0].message.content or "{}"
    return json.loads(content)


async def suggest_dynamic_pricing(context: dict[str, Any]) -> dict[str, Any]:
    user = format_dynamic_pricing_user(
        base_kwh=context["base_kwh"],
        base_hour=context["base_hour"],
        kw=context["kw"],
        connector=context["connector"],
        local_time=str(context["local_time"]),
        weather=str(context["weather"]),
        events=str(context["events"]),
        density_5km=int(context["density_5km"]),
        avg_peer_kwh=float(context["avg_peer_kwh"]),
    )
    return await _chat_json(DYNAMIC_PRICING_SYSTEM, user)


async def suggest_charger_ranking(context: dict[str, str]) -> dict[str, Any]:
    user = format_smart_match_user(**context)
    return await _chat_json(SMART_MATCH_SYSTEM, user)


async def explain_anomaly(
    planned_hours: float,
    active_hours: float,
    energy_kwh: float,
    kw: float,
    cost: float,
    flags: str,
) -> dict[str, Any]:
    user = format_anomaly_user(
        planned_hours=planned_hours,
        active_hours=active_hours,
        energy_kwh=energy_kwh,
        kw=kw,
        cost=cost,
        flags=flags,
    )
    return await _chat_json(ANOMALY_SYSTEM, user)


def heuristic_pricing(base_kwh: float, base_hour: float, density: int, hour: int) -> dict[str, Any]:
    """Fallback when OpenAI is unavailable."""
    mult = 1.0
    if density > 8:
        mult -= 0.05
    elif density < 3:
        mult += 0.08
    if 7 <= hour <= 9 or 17 <= hour <= 20:
        mult += 0.06
    sk = round(max(0.05, base_kwh * mult), 3)
    sh = round(max(0.5, base_hour * mult), 2)
    return {
        "suggested_price_kwh": sk,
        "suggested_price_hour": sh,
        "rationale": "Heuristic: peer density and peak-hour demand adjustment.",
        "confidence": 0.45,
    }


def heuristic_anomaly(
    planned_hours: float,
    active_hours: float,
    energy_kwh: float,
    kw: float,
) -> dict[str, Any]:
    flags: list[str] = []
    max_kwh = max(0.1, kw * min(active_hours, 48) * 1.15)
    if energy_kwh > max_kwh:
        flags.append("energy_exceeds_plausible_for_charger_kw")
    if active_hours > planned_hours * 1.5:
        flags.append("session_longer_than_booking_window")
    is_anomaly = len(flags) > 0
    return {
        "is_anomaly": is_anomaly,
        "severity": "high" if energy_kwh > max_kwh * 1.2 else ("medium" if is_anomaly else "low"),
        "reasons": flags,
        "recommended_action": "Hold payout and open dispute review" if is_anomaly else "No action",
    }
