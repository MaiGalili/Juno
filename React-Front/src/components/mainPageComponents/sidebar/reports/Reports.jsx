import CalendarDateInput from "../../../CalendarDateInput";
import ModalFrame from "../../../ModalFrame.jsx";
// components/mainPageComponents/sidebar/reports/Reports.jsx
import React, { useMemo, useState } from "react";
import s from "./reports.module.css";
import { format } from "date-fns";

import { getTaskLocation, useTravel, summarizeTravel } from "../../travel";
import { exportReportPDF } from "./printReport";

// Pull a location name + coords from a task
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
function downloadCSV(filename, rows, columns = Object.keys(rows[0] || {})) {
  const header = columns.join(",");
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

export default function Reports({
  open,
  onClose,
  tasks = [],
  userSettings, 
  userLocations = [],
}) {
  const [kind, setKind] = useState("week"); // day | week | month | year
  const [start, setStart] = useState(() => format(new Date(), "yyyy-MM-dd"));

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

  const { locMap, trips } = useTravel(inRange, userLocations, userSettings);
  const gmTravel = summarizeTravel(trips);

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
  function calculateTotals() {
    let scheduledMin = 0;
    const byCategory = new Map();
    const byLocation = new Map();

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

    // Working capacity minutes across days in range
    let capacityMin = 0;
    const d = new Date(startDate);
    while (d < endDate) {
      capacityMin += Math.max(0, dayEndMin - dayStartMin);
      d.setDate(d.getDate() + 1);
    }
    // Reserve travel and preparation once, even when they overlap an existing event.
    const intervals = inRange.flatMap(workIntervals);
    for (const task of inRange) {
      if (task.allDay) continue;
      const buffer = parseTimeToMin(task.raw?.task_buffertime ?? userSettings?.defult_buffer ?? "00:00");
      intervals.push(...workIntervals({ start: new Date(+task.start - buffer * 60000), end: task.start }));
    }
    for (const trip of trips || []) {
      if (!Number.isFinite(trip.duration_seconds)) continue;
      const minutes = Math.ceil(trip.duration_seconds / 60);
      intervals.push(...workIntervals({ start: new Date(+trip.arrival - minutes * 60000), end: trip.arrival }));
    }
    intervals.sort((a, b) => a[0] - b[0]);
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
    };
  }
  const totals = calculateTotals();

  const travelStatus = gmTravel?.status ?? "Calculating";
  const travelSuffix = travelStatus === "Estimated" ? " (estimated)" : "";

  const freeTime = gmTravel?.min == null ? travelStatus : toHM(totals.freeMin) + travelSuffix;
  const metrics = [
    ["Tasks", inRange.length - allDayCount], ["All-day events", allDayCount],
    ["Scheduled", toHM(totals.scheduledMin)], ["Free time", freeTime],
    ["Capacity", toHM(totals.capacityMin)],
    ["Travel time", gmTravel?.min == null ? travelStatus : toHM(gmTravel.min) + travelSuffix],
    ["Distance", gmTravel?.km == null ? travelStatus : gmTravel.km.toFixed(1) + " km" + travelSuffix],
  ];

  // CSV exports: per-task (detailed) and summary (totals + breakdowns)
  const taskRows = () => inRange.map((t) => {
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
  const exportCSV = () => {
    downloadCSV(
      `report_${format(startDate, "yyyyMMdd")}_${format(
        endDate,
        "yyyyMMdd"
      )}.csv`,
      taskRows(),
      ["title", "start", "end", "duration_min", "categories", "location", "note"]
    );
  };

  const summaryRows = [
      { section: "Totals", name: "Tasks", value: inRange.length - allDayCount },
      { section: "Totals", name: "All-day events", value: allDayCount },
      {
        section: "Totals",
        name: "Scheduled (min)",
        value: totals.scheduledMin,
      },
      { section: "Totals", name: "Free (min)", value: gmTravel?.min == null ? travelStatus : totals.freeMin },
      { section: "Totals", name: "Capacity (min)", value: totals.capacityMin },
      { section: "Totals", name: "Travel (min)", value: gmTravel?.min ?? travelStatus },
      {
        section: "Totals",
        name: "Distance (km)",
        value: gmTravel?.km?.toFixed(2) ?? travelStatus,
      },

      { section: "Totals", name: "Travel status", value: travelStatus },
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
  const exportSummaryCSV = () => {
    downloadCSV(
      `summary_${format(startDate, "yyyyMMdd")}_${format(
        endDate,
        "yyyyMMdd"
      )}.csv`,
      summaryRows
    );
  };

  if (!open) return null;

  return (
    <ModalFrame label="Create report" onClose={onClose}>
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
            <label className={s.label} htmlFor="report-start">Start date</label>
            <CalendarDateInput id="report-start"
              value={start}
              onChange={value => { if (value) setStart(value); }}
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
        <div className={s.preview} role="region" aria-label="Report preview" tabIndex={0}>
          <div className={s.kpis}>
            {metrics.map(([name, value]) => (
              <div className={s.kpi} key={name}>
                <div className={s.kpiTitle}>{name}</div>
                <div className={s.kpiValue}>{value}</div>
              </div>
            ))}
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
          <button className={s.btnGhost} onClick={exportSummaryCSV} disabled={!gmTravel}>
            Summary CSV
          </button>
          <button className={s.btnPrimary} disabled={!gmTravel} onClick={() => exportReportPDF({ startDate, endDate, metrics, totals, tasks: taskRows(), travelStatus })}>
            Save as PDF
          </button>
          <button className={s.btnGhost} onClick={exportCSV}>
            Download CSV
          </button>
        </div>
      </div>
    </div>
    </ModalFrame>
  );
}
