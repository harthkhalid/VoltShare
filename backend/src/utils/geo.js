// Haversine + bounding-box helpers for location discovery.
// No PostGIS needed — chargers store indexed lat/lng floats.

function toRad(d) { return (d * Math.PI) / 180; }

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function boundingBox(lat, lng, radiusKm) {
  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.max(0.2, Math.cos(toRad(lat))));
  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLng: lng - lngDelta,
    maxLng: lng + lngDelta,
  };
}

// Rough session cost estimate: max(per-kWh, per-hour) heuristic.
// kwh estimate = kwSpeed * hours * 0.85 efficiency; cost = kwh * priceKwh + hours * priceHour.
function estimateBooking(charger, startTime, endTime) {
  const ms = new Date(endTime) - new Date(startTime);
  const hours = Math.max(0.25, ms / 3600000);
  const kwh = charger.kwSpeed * hours * 0.85;
  const cost = kwh * charger.priceKwh + hours * (charger.priceHour || 0);
  return { hours: round2(hours), kwh: round2(kwh), amountCents: Math.round(cost * 100) };
}

function round2(n) { return Math.round(n * 100) / 100; }

function splitPlatformFee(amountCents, feeBps) {
  const fee = Math.round((amountCents * feeBps) / 10000);
  return { platformFeeCents: fee, hostPayoutCents: amountCents - fee };
}

module.exports = { haversineKm, boundingBox, estimateBooking, splitPlatformFee };
