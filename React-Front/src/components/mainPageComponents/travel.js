import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";

export function getTaskLocation(task, locMap) {
  const raw = task?.raw || {};

  // 1) custom location (task/raw)
  const customLat =
    raw.custom_location_latitude ?? task?.custom_location_latitude;
  const customLng =
    raw.custom_location_longitude ?? task?.custom_location_longitude;
  const customAddr =
    raw.custom_location_address ?? task?.custom_location_address;
  if (customLat != null && customLng != null) {
    return {
      name: customAddr || "Custom place",
      lat: Number(customLat),
      lng: Number(customLng),
    };
  }

  // Prefer the latest saved coordinates after an address edit.
  const locId = task?.location_id ?? raw?.location_id ?? null; 
  if (locId != null && locMap) {
    const loc = locMap.get(String(locId));
    if (loc) {
      const lat = loc.location_latitude ?? loc.latitude ?? loc.lat ?? null;
      const lng = loc.location_longitude ?? loc.longitude ?? loc.lng ?? null;
      const name =
        loc.location_name ?? loc.name ?? loc.location_address ?? "Location";
      if (lat != null && lng != null) {
        return { name, lat: Number(lat), lng: Number(lng) };
      }
      return { name, lat: null, lng: null };
    }
  }

  // Older task responses may only include a joined location.
  const joined = raw.raw || raw;
  const rawLat =
    joined.location_latitude ?? joined.loc_latitude ?? joined.latitude ?? null;
  const rawLng =
    joined.location_longitude ?? joined.loc_longitude ?? joined.longitude ?? null;
  const rawName = joined.location_name || joined.location_address;
  if (rawLat != null && rawLng != null) {
    return {
      name: rawName || "Location",
      lat: Number(rawLat),
      lng: Number(rawLng),
    };
  }

  return { name: customAddr || (locId != null ? "Location" : ""), lat: null, lng: null };
}

export function buildTravelLegs(tasks, locMap, defaultLocationId, defaultBuffer) {
  // Only tasks with concrete times (skip all-day)
  const clean = tasks.filter(
    (t) =>
      t?.start &&
      t?.end &&
      !(t.task_all_day === 1 || t.task_all_day === true || t?.raw?.task_all_day)
  );

  // Group by day to avoid cross-day legs
  const byDay = new Map();
  for (const t of clean) {
    const key = format(t.start, "yyyy-MM-dd");
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(t);
  }

  const legs = [];
  for (const [, list] of byDay) {
    list.sort((a, b) => a.start - b.start);

    let origin = getTaskLocation({ location_id: defaultLocationId }, locMap);
    for (let i = 0; i < list.length; i++) {
      const B = getTaskLocation(list[i], locMap);
      if (!B.name && B.lat == null) continue; // An anywhere task does not move the user.
      const A = origin;
      origin = B;
      if (A.lat != null && B.lat != null && A.lat === B.lat && A.lng === B.lng) continue;

      const task = list[i];
      const buffer = task.raw?.task_buffertime ?? task.task_buffertime ?? task.buffer_time ?? defaultBuffer ?? "00:00";
      const [hours, minutes, seconds = 0] = String(buffer).split(":").map(Number);
      const arrival = new Date(+task.start - ((hours * 60 + minutes) * 60 + seconds) * 1000);
      legs.push({
        arrival,
        target: list[i],
        previous: list[i - 1],
        from: A.lat == null || A.lng == null ? null : { lat: A.lat, lng: A.lng },
        to: B.lat == null || B.lng == null ? null : { lat: B.lat, lng: B.lng },
      });
    }
  }
  return legs;
}

export function useTravel(tasks, locations, settings, targetId) {
  const locMap = useMemo(() => new Map(locations.map(l => [String(l.location_id), l])), [locations]);
  const defaultLocationId = settings?.default_location_id;
  const mode = settings?.travel_mode || "driving";
  const defaultBuffer = settings?.defult_buffer;
  const legs = useMemo(() => {
    const all = buildTravelLegs(tasks, locMap, defaultLocationId, defaultBuffer);
    return targetId == null ? all : all.filter(leg => leg.target.id === targetId);
  }, [tasks, locMap, defaultLocationId, defaultBuffer, targetId]);
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (!legs.length) return;
    const controller = new AbortController();
    async function load() {
      let results = [];
      try {
        const response = await fetch("http://localhost:8801/api/travel/matrix", {
          method: "POST", credentials: "include", signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, legs: legs.map(({ from, to, arrival }) => ({ from, to, arrivalSec: Math.floor(+arrival / 1000) })) }),
        });
        if (response.ok) results = (await response.json()).results || [];
      } catch {
        // Missing results are shown as unknown.
      }
      if (!controller.signal.aborted) {
        const trips = legs.map((leg, i) => ({ ...leg, ...results[i] }));
        setSnapshot({ legs, mode, trips });
      }
    }
    load();
    return () => controller.abort();
  }, [legs, mode]);
  const trips = !legs.length ? [] : snapshot?.legs === legs && snapshot.mode === mode ? snapshot.trips : null;
  return { locMap, trips };
}

export function summarizeTravel(trips) {
  if (!trips) return null;
  if (trips.some(t => !Number.isFinite(t.duration_seconds) || !Number.isFinite(t.distance_meters))) {
    return { min: null, km: null, status: "Unknown" };
  }
  const seconds = trips.reduce((n, t) => n + t.duration_seconds, 0);
  const meters = trips.reduce((n, t) => n + t.distance_meters, 0);
  const status = trips.some(t => t.status === "ESTIMATED") ? "Estimated" : "Route";
  return { min: Math.ceil(seconds / 60), km: meters / 1000, status: trips.length ? status : "No travel" };
}

export function calendarWithTravel(tasks, trips) {
  if (!trips) return tasks;
  const unknown = new Set();
  const segments = [];
  for (const trip of trips) {
    const target = trip.target;
    if (!Number.isFinite(trip.duration_seconds)) {
      unknown.add(target.id);
      continue;
    }
    if (trip.duration_seconds === 0) continue;
    const minutes = Math.ceil(trip.duration_seconds / 60);
    const start = new Date(+trip.arrival - minutes * 60000);
    const label = (trip.status === "ESTIMATED" ? "Est. travel " : "Travel ") + minutes + " min";
    const detail = trip.source === "standard_route" ? " (standard route, without traffic)" :
      trip.source === "previous_route" ? " (previous route estimate)" : "";
    const prefix = label + detail + " - Leave at ";
    const title = prefix + format(start, "HH:mm") + " for " + target.title +
      (trip.previous && start < trip.previous.end ? " - overlaps previous task" : "");
    segments.push({ id: "trip-" + target.id, start, end: trip.arrival, title, travelLabel: label, travelTo: target });
  }
  return tasks.map(t => unknown.has(t.id) ? { ...t, title: t.title + " (travel time unknown)" } : t).concat(segments);
}
