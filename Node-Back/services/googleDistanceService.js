const fetch = require("node-fetch");

const { reserveTravelRequests } = require("./googleQuota");

const cache = new Map();
const ttlMs = 5 * 60 * 1000;
const speeds = { driving: 35, walking: 5, bicycling: 15, transit: 25 };
const unknown = { distance_meters: null, duration_seconds: null, status: "UNKNOWN" };

function validPoint(p) {
  return p && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lng) && Math.abs(p.lng) <= 180;
}

function estimate(from, to, mode) {
  const rad = Math.PI / 180;
  const a = Math.sin((to.lat - from.lat) * rad / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin((to.lng - from.lng) * rad / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
  return { distance_meters: km * 1000, duration_seconds: km / speeds[mode] * 3600, status: "ESTIMATED" };
}

async function travelLeg(from, to, mode = "driving", departSec = Date.now() / 1000, arrivalSec) {
  if (!validPoint(from) || !validPoint(to)) return unknown;
  if (from.lat === to.lat && from.lng === to.lng) return { distance_meters: 0, duration_seconds: 0, status: "OK" };
  if (!Object.hasOwn(speeds, mode)) mode = "driving";
  const now = Date.now();
  if (Number.isFinite(arrivalSec)) {
    if (arrivalSec < now / 1000) return estimate(from, to, mode);
    departSec = arrivalSec - estimate(from, to, mode).duration_seconds;
  }
  const departure = Math.max(Math.floor(departSec), Math.floor(now / 1000) + 60);
  const key = [from.lat, from.lng, to.lat, to.lng, mode, Math.floor(departure / 300)].join("|");
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.result;
  if (process.env.GOOGLE_TRAVEL_LIVE !== "true" || !process.env.GOOGLE_MAPS_API_KEY) return estimate(from, to, mode);

  const params = new URLSearchParams({
    origins: from.lat + "," + from.lng,
    destinations: to.lat + "," + to.lng,
    mode,
    key: process.env.GOOGLE_MAPS_API_KEY,
  });
  if (mode === "driving" || mode === "transit") params.set("departure_time", String(departure));
  let result;
  try {
    if (!await reserveTravelRequests()) return estimate(from, to, mode);
    const response = await fetch("https://maps.googleapis.com/maps/api/distancematrix/json?" + params, { timeout: 5000 });
    if (!response.ok) return estimate(from, to, mode);
    const data = await response.json();
    const el = data.rows?.[0]?.elements?.[0];
    if (["ZERO_RESULTS", "NOT_FOUND", "MAX_ROUTE_LENGTH_EXCEEDED"].includes(el?.status)) return unknown;
    const meters = el?.distance?.value;
    const seconds = el?.duration_in_traffic?.value ?? el?.duration?.value;
    if (data.status !== "OK" || el?.status !== "OK" || !Number.isFinite(meters) || meters < 0 ||
        !Number.isFinite(seconds) || seconds < 0) return estimate(from, to, mode);
    result = { distance_meters: meters, duration_seconds: seconds, status: "OK" };
  } catch {
    return estimate(from, to, mode);
  }
  if (cache.size >= 2000) cache.delete(cache.keys().next().value);
  cache.set(key, { expires: now + ttlMs, result });
  return result;
}

module.exports = { travelLeg };
