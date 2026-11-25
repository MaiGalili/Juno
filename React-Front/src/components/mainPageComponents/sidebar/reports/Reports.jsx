// components/mainPageComponents/sidebar/reports/Reports.jsx
import React, { useMemo, useState, useEffect } from "react";
import s from "./reports.module.css";
import { format } from "date-fns";

// Helpers

// Approximate distance (km) between two coords (used for fallback travel calc)
function haversineKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return 0;
  const toRad = (x) => (x * Math.PI) / 180;
  const R = 6371; // km
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Average speeds for fallback 
const speedKmhByMode = {
  driving: 35, 
  walking: 5,
  bicycling: 15,
  transit: 25,
};

// Pull a location name + coords from a task
function getTaskLocation(task, locMap) {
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

  // 2) favorite from the JOIN 
  const rawLat =
    raw.location_latitude ?? raw.loc_latitude ?? raw.latitude ?? null;
  const rawLng =
    raw.location_longitude ?? raw.loc_longitude ?? raw.longitude ?? null;
  const rawName = raw.location_name || raw.location_address;
  if (rawLat != null && rawLng != null) {
    return {
      name: rawName || "Location",
      lat: Number(rawLat),
      lng: Number(rawLng),
    };
  }

  // 3) fallback by location_id via userLocations map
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

  return { name: "", lat: null, lng: null };
}

const toHM = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
};

const parseTimeToMin = (hhmm = "00:00") => {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

const endOfRange = (start, kind) => {
  const d = new Date(start);
  if (kind === "day") d.setDate(d.getDate() + 1);
  else if (kind === "week") d.setDate(d.getDate() + 7);
  else if (kind === "month") d.setMonth(d.getMonth() + 1);
  else if (kind === "year") d.setFullYear(d.getFullYear() + 1);
  return d;
};



// Client-side CSV builder
function downloadCSV(filename, rows) {
  const header = Object.keys(rows[0] || {}).join(",");
  const body = rows
    .map((r) =>
      Object.values(r)
        .map(
          (v) =>
            `"${String(v ?? "")
              .replaceAll('"', '""')
              .replaceAll("\n", " ")}"`
        )
        .join(",")
    )
    .join("\n");
  const csv = header + "\n" + body;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Build travel “legs” between consecutive tasks per day
function buildTravelLegs(tasks, locMap) {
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

    for (let i = 0; i < list.length - 1; i++) {
      const A = getTaskLocation(list[i], locMap);
      const B = getTaskLocation(list[i + 1], locMap);

      if (A.lat == null || B.lat == null) continue;
      if (A.lat === B.lat && A.lng === B.lng) continue;

      legs.push({
        from: { lat: A.lat, lng: A.lng },
        to: { lat: B.lat, lng: B.lng },
      });
    }
  }
  return legs;
}

export default function Reports({
  open,
  onClose,
  tasks = [],
  userSettings, 
  userLocations = [],
}) {
  const [kind, setKind] = useState("week"); // day | week | month | year
  const [start, setStart] = useState(() => format(new Date(), "yyyy-MM-dd"));

  // Aggregated Google travel (updated via effect)
  const [gmTravel, setGmTravel] = useState({
    km: 0,
    min: 0,
    usedFallback: false,
  });
  const mode = (userSettings?.travel_mode || "driving").toLowerCase();

  const startDate = useMemo(() => new Date(`${start}T00:00:00`), [start]);
  const endDate = useMemo(() => endOfRange(startDate, kind), [startDate, kind]);

  // Filter tasks that overlap the range
  const inRange = useMemo(() => {
    const a = startDate.getTime();
    const b = endDate.getTime();
    return tasks.filter((t) => {
      if (!t?.start || !t?.end) return false;
      const s = t.start.getTime();
      const e = t.end.getTime();
      return e > a && s < b; // overlap
    });
  }, [tasks, startDate, endDate]);

  const allDayCount = inRange.filter(t => t.raw?.task_all_day).length;

  // Working hours clip (per day)
  const dayStartMin = parseTimeToMin(userSettings?.start_day_time || "08:00");
  const dayEndMin = parseTimeToMin(userSettings?.end_day_time || "21:00");

  // User locations by id
  const locMap = useMemo(() => {
    const m = new Map();
    for (const l of userLocations) m.set(String(l.location_id), l);
    return m;
  }, [userLocations]);

  // Compute scheduled minutes for a task, clipped into working hours per day
  function workIntervals(t) {
    if (!t.start || !t.end || (t.raw?.task_all_day && !t.raw.blocks_time)) return [];
    const first = Math.max(+t.start, +startDate);
    const last = Math.min(+t.end, +endDate);
    const day = new Date(first);
    day.setHours(0, 0, 0, 0);
    const intervals = [];
    while (+day < last) {
      const workStart = new Date(day);
      const workEnd = new Date(day);
      workStart.setMinutes(dayStartMin);
      workEnd.setMinutes(dayEndMin);
      const from = Math.max(first, +workStart);
      const to = Math.min(last, +workEnd);
      if (to > from) intervals.push([from, to]);
      day.setDate(day.getDate() + 1);
    }
    return intervals;
  }

  function durationWithinWorkday(t) {
    return workIntervals(t).reduce((sum, [from, to]) => sum + (to - from) / 60000, 0);
  }

  // Totals & breakdowns
  const totals = useMemo(() => {
    let scheduledMin = 0;
    const byCategory = new Map();
    const byLocation = new Map();

    // Travel fallback (used only if Google call fails)
    const mode = (userSettings?.travel_mode || "driving").toLowerCase();
    const kmh = speedKmhByMode[mode] ?? 30;
    let travelKm = 0;
    let travelMin = 0;

    // Sort only the tasks in range by start for travel calc
    const sorted = [...inRange]
      .filter(
        (t) =>
          !(
            t.task_all_day === 1 ||
            t.task_all_day === true ||
            t?.raw?.task_all_day
          )
      )
      .sort((a, b) => a.start - b.start);

    for (const t of inRange) {
      const mins = durationWithinWorkday(t);
      scheduledMin += mins;

      // Categories aggregation
      const cats = Array.isArray(t.categories) ? t.categories : [];
      if (cats.length === 0) {
        byCategory.set(
          "(Uncategorized)",
          (byCategory.get("(Uncategorized)") || 0) + mins
        );
      } else {
        cats.forEach((c) => {
          const key = c.category_name || c.name || "Category";
          byCategory.set(key, (byCategory.get(key) || 0) + mins);
        });
      }

      // Location aggregation
      const loc = getTaskLocation(t, locMap);
      if (loc.name) {
        byLocation.set(loc.name, (byLocation.get(loc.name) || 0) + mins);
      }
    }

    // Fallback travel legs between consecutive tasks (km + mins)
    for (let i = 0; i < sorted.length - 1; i++) {
      const A = getTaskLocation(sorted[i], locMap);
      const B = getTaskLocation(sorted[i + 1], locMap);
      if (A.lat == null || B.lat == null) continue;
      if (A.lat === B.lat && A.lng === B.lng) continue;

      const km = haversineKm(A, B);
      travelKm += km;
      travelMin += Math.ceil((km / kmh) * 60);
    }

    // Working capacity minutes across days in range
    let capacityMin = 0;
    const d = new Date(startDate);
    while (d < endDate) {
      capacityMin += Math.max(0, dayEndMin - dayStartMin);
      d.setDate(d.getDate() + 1);
    }
    const intervals = inRange.flatMap(workIntervals).sort((a, b) => a[0] - b[0]);
    let busyMin = 0;
    let previousEnd = -Infinity;
    for (const [from, to] of intervals) {
      busyMin += Math.max(0, to - Math.max(from, previousEnd)) / 60000;
      previousEnd = Math.max(previousEnd, to);
    }
    const freeMin = Math.max(0, capacityMin - busyMin);

    const catRows = Array.from(byCategory.entries())
      .map(([name, mins]) => ({ name, mins }))
      .sort((a, b) => b.mins - a.mins);
    const locRows = Array.from(byLocation.entries())
      .map(([name, mins]) => ({ name, mins }))
      .sort((a, b) => b.mins - a.mins);

    return {
      scheduledMin,
      freeMin,
      capacityMin,
      catRows,
      locRows,
      travelKm,
      travelMin,
    };
  }, [
    inRange,
    startDate,
    endDate,
    dayStartMin,
    dayEndMin,
    userSettings?.travel_mode,
  ]);

  // Compute Google-based travel (meters/seconds) with fallback to haversine
  useEffect(() => {
    let cancelled = false;

    async function computeTravel() {
      const legs = buildTravelLegs(inRange, locMap);
      if (legs.length === 0) {
        if (!cancelled) setGmTravel({ km: 0, min: 0, usedFallback: false });
        return;
      }

      try {
        const res = await fetch("http://localhost:8801/api/travel/matrix", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ legs, mode }),
        });
        const data = await res.json();

        if (data?.success) {
          // Expected backend response: meters + seconds
          const km = (data.meters || 0) / 1000;
          const min = Math.round((data.seconds || 0) / 60);
          if (!cancelled) setGmTravel({ km, min, usedFallback: false });
          return;
        }
        throw new Error("distance matrix failed");
      } catch (e) {
        // Fallback (no Google or API error): estimate by haversine + average speed
        let travelKm = 0;
        let travelMin = 0;
        const kmh = speedKmhByMode[mode] ?? 30;
        const sorted = [...inRange]
          .filter(
            (t) =>
              !(
                t.task_all_day === 1 ||
                t.task_all_day === true ||
                t?.raw?.task_all_day
              )
          )
          .sort((a, b) => a.start - b.start);
        for (let i = 0; i < sorted.length - 1; i++) {
          const A = getTaskLocation(sorted[i], locMap);
          const B = getTaskLocation(sorted[i + 1], locMap);
          if (A.lat == null || B.lat == null) continue;
          if (A.lat === B.lat && A.lng === B.lng) continue;
          const km = haversineKm(A, B);
          travelKm += km;
          travelMin += Math.ceil((km / kmh) * 60);
        }
        if (!cancelled)
          setGmTravel({ km: travelKm, min: travelMin, usedFallback: true });
      }
    }

    computeTravel();
    return () => {
      cancelled = true;
    };
  }, [inRange, locMap, mode]);

  // CSV exports: per-task (detailed) and summary (totals + breakdowns)
  const exportCSV = () => {
    const rows = inRange.map((t) => {
      const loc = getTaskLocation(t, locMap);
      return {
        title: t.title,
        start: t.start ? format(t.start, "yyyy-MM-dd HH:mm") : "",
        end: t.end ? format(t.end, "yyyy-MM-dd HH:mm") : "",
        duration_min: durationWithinWorkday(t),
        categories: Array.isArray(t.categories)
          ? t.categories.map((c) => c.category_name || c.name).join("; ")
          : "",
        location: loc.name || "",
        note: t.note || "",
      };
    });
    downloadCSV(
      `report_${format(startDate, "yyyyMMdd")}_${format(
        endDate,
        "yyyyMMdd"
      )}.csv`,
      rows
    );
  };

  const exportSummaryCSV = () => {
    const rows = [
      { section: "Totals", name: "Tasks", value: inRange.length - allDayCount },
      { section: "Totals", name: "All-day events", value: allDayCount },
      {
        section: "Totals",
        name: "Scheduled (min)",
        value: totals.scheduledMin,
      },
      { section: "Totals", name: "Free (min)", value: totals.freeMin },
      { section: "Totals", name: "Capacity (min)", value: totals.capacityMin },
      { section: "Totals", name: "Travel (min)", value: gmTravel.min },
      {
        section: "Totals",
        name: "Distance (km)",
        value: gmTravel.km.toFixed(2),
      },

      ...totals.catRows.map((r) => ({
        section: "By Category",
        name: r.name,
        value: r.mins,
      })),
      ...totals.locRows.map((r) => ({
        section: "By Location",
        name: r.name,
        value: r.mins,
      })),
    ];
    downloadCSV(
      `summary_${format(startDate, "yyyyMMdd")}_${format(
        endDate,
        "yyyyMMdd"
      )}.csv`,
      rows
    );
  };

  if (!open) return null;

  return (
    <div className={s.backdrop}>
      <div className={s.modal}>
        <div className={s.header}>
          <h2>Create Report</h2>
          <button className={s.iconBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {/* Range controls */}
        <div className={s.controls}>
          <div className={s.group}>
            <div className={s.label}>Duration</div>
            <div className={s.segmented}>
              {["day", "week", "month", "year"].map((k) => (
                <button
                  key={k}
                  className={k === kind ? s.segActive : s.seg}
                  onClick={() => setKind(k)}
                >
                  {k[0].toUpperCase() + k.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className={s.group}>
            <label className={s.label}>Start date</label>
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className={s.input}
            />
          </div>

          <div className={s.group}>
            <div className={s.label}>Range</div>
            <div className={s.rangeBox}>
              {format(startDate, "dd/MM/yyyy")} –{" "}
              {format(new Date(+endDate - 1), "dd/MM/yyyy")}
            </div>
          </div>
        </div>

        {/* Breakdowns */}
        <div className={s.preview}>
          <div className={s.kpis}>
            <div className={s.kpi}>
              <div className={s.kpiTitle}>Tasks</div>
              <div className={s.kpiValue}>{inRange.length - allDayCount}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiTitle}>All-day events</div>
              <div className={s.kpiValue}>{allDayCount}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiTitle}>Scheduled</div>
              <div className={s.kpiValue}>{toHM(totals.scheduledMin)}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiTitle}>Free time</div>
              <div className={s.kpiValue}>{toHM(totals.freeMin)}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiTitle}>Capacity</div>
              <div className={s.kpiValue}>{toHM(totals.capacityMin)}</div>
            </div>
          </div>

          <div className={s.kpi}>
            <div className={s.kpiTitle}>Travel time</div>
            <div className={s.kpiValue}>{toHM(gmTravel.min)}</div>
          </div>
          <div className={s.kpi}>
            <div className={s.kpiTitle}>Distance</div>
            <div className={s.kpiValue}>
              {gmTravel.km.toFixed(1)} km
              {gmTravel.usedFallback ? " (est.)" : ""}
            </div>
          </div>

          <div className={s.columns}>
            <div className={s.col}>
              <h4>By Category</h4>
              <ul className={s.list}>
                {totals.catRows.map((r) => (
                  <li key={r.name} className={s.row}>
                    <span className={s.rowName}>{r.name}</span>
                    <span className={s.rowVal}>{toHM(r.mins)}</span>
                  </li>
                ))}
                {totals.catRows.length === 0 && (
                  <li className={s.muted}>
                    No categorized time in this range.
                  </li>
                )}
              </ul>
            </div>

            <div className={s.col}>
              <h4>By Location</h4>
              <ul className={s.list}>
                {totals.locRows.map((r) => (
                  <li key={r.name} className={s.row}>
                    <span className={s.rowName}>{r.name}</span>
                    <span className={s.rowVal}>{toHM(r.mins)}</span>
                  </li>
                ))}
                {totals.locRows.length === 0 && (
                  <li className={s.muted}>No location time in this range.</li>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className={s.actions}>
          <button className={s.btnGhost} onClick={onClose}>
            Close
          </button>
          <button className={s.btnGhost} onClick={exportSummaryCSV}>
            Summary CSV
          </button>
          <button className={s.btnPrimary} onClick={exportCSV}>
            Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
