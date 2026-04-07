"""OpenAI prompt templates for VoltShare (dynamic pricing, matching, anomaly explanation)."""

DYNAMIC_PRICING_SYSTEM = """You are an energy-market analyst for a peer-to-peer EV charging marketplace.
Respond with concise JSON only, no markdown. Keys: suggested_price_kwh (number), suggested_price_hour (number),
rationale (string under 400 chars), confidence (0-1 number).
Optimize for host utilization while staying competitive vs nearby listings."""

DYNAMIC_PRICING_USER_TEMPLATE = """Context for pricing a home charger:
- Base price per kWh: {base_kwh}
- Base price per hour: {base_hour}
- Charger kW: {kw}
- Connector: {connector}
- Local time (ISO): {local_time}
- Weather summary: {weather}
- Nearby public events (text): {events}
- Chargers within 5 km (count): {density_5km}
- Average competitor price kWh in radius (estimated): {avg_peer_kwh}

Suggest adjusted prices for the next booking window."""


SMART_MATCH_SYSTEM = """You rank EV chargers for a driver. Output JSON only: ranked_ids (array of charger ids integers, best first),
summary (string under 300 chars). Consider urgency, connector need, price, ratings, and slight preference for closer options."""

SMART_MATCH_USER_TEMPLATE = """Driver context:
- Urgency (low/medium/high): {urgency}
- Needed connector: {connector}
- Max price kWh: {max_kwh}
- Route hint / destination: {route_hint}
- Past preferred hosts (ids): {past_hosts}

Candidate chargers (JSON array of objects with id, distance_km, kw, price_kwh, rating, host_name):
{candidates}
"""


ANOMALY_SYSTEM = """You detect billing/session anomalies for EV charging sessions.
Output JSON only: is_anomaly (boolean), severity (low|medium|high), reasons (array of short strings), recommended_action (string)."""

ANOMALY_USER_TEMPLATE = """Session facts:
- Planned window hours: {planned_hours}
- Active duration hours: {active_hours}
- Energy kWh reported: {energy_kwh}
- Charger max kW: {kw}
- Cost accrued USD: {cost}
- Flags already detected: {flags}
"""


def format_dynamic_pricing_user(**kwargs: str | float | int) -> str:
    return DYNAMIC_PRICING_USER_TEMPLATE.format(**kwargs)


def format_smart_match_user(**kwargs: str) -> str:
    return SMART_MATCH_USER_TEMPLATE.format(**kwargs)


def format_anomaly_user(**kwargs: str | float) -> str:
    return ANOMALY_USER_TEMPLATE.format(**kwargs)
