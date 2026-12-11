// suggestionController.js
const taskRepo = require("../repositories/taskRepo");
const userRepo = require("../repositories/userRepo");
const locationRepo = require("../repositories/locationRepo");
const { travelLeg } = require("../services/googleDistanceService");

async function travelMinutesWithSource(from, to, mode, arrivalSec) {
  if (!from || !to) return { mins: null, source: "location unspecified" };
  const leg = await travelLeg(from, to, mode, undefined, arrivalSec);
  if (leg.status === "UNKNOWN") return { mins: null, source: "unknown" };
  return { mins: Math.ceil(leg.duration_seconds / 60), source: leg.status === "ESTIMATED" ? "estimated" : "route" };
}

// Compute free slots (with travel) between two locations
async function buildFreeWithTravelAsync(
  busyWithLoc,
  dayStartMin,
  dayEndMin,
  neededMin,
  bufferMin,
  candidateLoc,
  stepMin,
  maxPerGap,
  travelMode,
  dateEpochSec,
  defaultStartLoc
) {
  const res = [];
  // Frame the day start and end with synthetic zero-length intervals
  const guards = [
    { end: dayStartMin, loc: defaultStartLoc },
    ...busyWithLoc,
    { start: dayEndMin, loc: null },
  ];

  let origin = defaultStartLoc;
  for (let i = 0; i < guards.length - 1; i++) {
    const previous = guards[i];
    if (previous.loc) origin = previous.loc;
    const next = guards[i + 1];
    const departure = Math.max(previous.end, dayStartMin);
    const deadline = Math.min(next.start - (next.buffer || 0), dayEndMin);
    if (deadline - departure < neededMin + bufferMin) continue;

    // An intervening phone call occupies time but preserves the person's location.
    const nextIndex = guards.findIndex((item, index) => index > i && item.entryLoc);
    const destination = guards[nextIndex];
    const arrival = destination && destination.start - (destination.buffer || 0);
    const outgoing = destination
      ? await travelMinutesWithSource(candidateLoc || origin, destination.entryLoc, travelMode, dateEpochSec + arrival * 60)
      : { mins: 0, source: "no next task" };
    if (outgoing.mins === null) continue;
    const leaveBy = destination ? arrival - outgoing.mins : dayEndMin;
    if (nextIndex > i + 1 && guards[nextIndex - 1].end > leaveBy) continue;
    const earliest = departure + bufferMin;
    let count = 0;
    const latest = Math.min(deadline, leaveBy) - neededMin;
    const firstOnGrid = Math.ceil(earliest / stepMin) * stepMin;
    // Try the final feasible minute as well when the gap ends between grid points.
    for (let slot = firstOnGrid; earliest <= latest && slot < latest + stepMin; slot += stepMin) {
      const start = Math.min(slot, latest);
      const end = start + neededMin;
      const incoming = candidateLoc
        ? await travelMinutesWithSource(origin, candidateLoc, travelMode, dateEpochSec + (start - bufferMin) * 60)
        : { mins: 0, source: "anywhere" };
      if (incoming.mins === null || start - bufferMin - incoming.mins < departure) continue;
      const sources = [incoming.source, outgoing.source];
      const notes = [`Travel before: ${incoming.mins} min. After: ${outgoing.mins} min.`];
      if (sources.includes("estimated")) notes.push("Includes estimated travel.");
      if (sources.includes("location unspecified")) notes.push("Missing location: unmeasured travel is excluded.");
      res.push({ start, end, travelNote: notes.join(" "),
        meta: `+${incoming.mins}m / +${outgoing.mins}m [${sources.join(",")}]` });
      if (++count >= maxPerGap) break;
    }
  }
  return res;
}

// Basic time/date utils

// Parse "HH:MM" to minutes-from-midnight
const parseHHMM = (s) => {
  if (!s) return 0;
  const [h, m] = s.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};

// Format minutes-from-midnight to "HH:MM"
const toHHMM = (mins) =>
  `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(
    mins % 60
  ).padStart(2, "0")}`;

// Convert "YYYY-MM-DD" (string) to a Date
const dayKey = (dateStr) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// Add N days
const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

//Format Date to "YYYY-MM-DD"
const fmtDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

//Normalize various date-like inputs to "YYYY-MM-DD"
function toYMD(input) {
  if (!input) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : fmtDate(d);
}

// Returns suggested free slots (start/end) considering:
// user's working day bounds, default buffer and travel_mode,
// existing assigned tasks, candidate location, and time window derived from startDate OR dueDate
exports.getSuggestions = async (req, res) => {
  try {
    const userEmail = req.session?.userEmail;
    if (!userEmail)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    const {
      duration,
      dueDate,
      dueTime,
      startDate,
      bufferTime,
      locationId,
      customLat,
      customLng,
      customCoords,
      customAddress,
      nowYMD,
      nowMinOfDay,
      offset = 0,
      limit = 3,
    } = req.body || {};

    if (!duration || (!dueDate && !startDate)) {
      return res.status(400).json({
        success: false,
        message: "duration and (dueDate OR startDate) are required",
      });
    }

    // 1) Utility to clamp "HH:MM:SS" or "HH:MM" down to "HH:MM"
    const normHHMM = (t) =>
      typeof t === "string" && t.length >= 5 ? t.slice(0, 5) : null;

    // 2) Normalize dates before computations
    const dueDateYMD = toYMD(dueDate);
    const startDateYMD = toYMD(startDate);

    // 3) Pull user settings (default buffer / day bounds / travel_mode / default_location_id)
    const user = await userRepo.getSettings(userEmail);
    const dayStart = user.start_day_time || "08:00:00";
    const dayEnd = user.end_day_time || "21:00:00";
    const defaultBuffer = user.defult_buffer || "00:10:00";

    // 4) Normalize input times now that defaults are known
    const durHHMM = normHHMM(duration);
    const dueTimeHHMM = normHHMM(dueTime);
    const bufHHMM = normHHMM(bufferTime) || defaultBuffer.slice(0, 5);

    // 5) Convert to minutes (duration must be > 0)
    const needMin = parseHHMM(durHHMM);
    if (needMin <= 0) {
      return res.status(400).json({
        success: false,
        message: "duration must be greater than 00:00",
      });
    }
    const bufMin = parseHHMM(bufHHMM);
    const stepMin = Math.max(15, bufMin); // grid step for proposals

    // 6) Default start-of-day location
    let defaultStartLoc = null;
    if (user.default_location_id) {
      const dl = await locationRepo.getUserLocationById(
        userEmail,
        Number(user.default_location_id)
      );
      if (dl && dl.lat != null && dl.lng != null) {
        defaultStartLoc = { lat: Number(dl.lat), lng: Number(dl.lng) };
      }
    }

    // Define search window (dates)
    const todayStr = toYMD(nowYMD) || fmtDate(new Date());
    const parsedNow = Number(nowMinOfDay);
    const nowMin = Number.isFinite(parsedNow)
      ? parsedNow
      : new Date().getHours() * 60 + new Date().getMinutes();
    const minLeadMin = Math.max(bufMin, 30); // enforce minimal lead time from "now"

    let searchStartDate = dayKey(todayStr);
    let searchEndDate,
      endTimeLimitMin = null;

    if (startDateYMD) {
      // Start from startDate but don't allow past dates before "today"
      const start = dayKey(startDateYMD);
      const today = dayKey(todayStr);
      searchStartDate = start < today ? today : start;
      searchEndDate = dayKey(startDateYMD);
    } else if (dueDateYMD) {
      if (dueTimeHHMM) {
        searchEndDate = dayKey(dueDateYMD);
        endTimeLimitMin = parseHHMM(dueTimeHHMM);
      } else {
        // No dueTime -> search until the day before dueDate
        searchEndDate = addDays(dayKey(dueDateYMD), -1);
      }
    }

    // No feasible window
    if (fmtDate(searchEndDate) < fmtDate(searchStartDate)) {
      return res.json({ success: true, data: [] });
    }

    // Fetch existing assigned tasks (with location columns) within the window
    const assigned = await taskRepo.getAssignedBetween(
      userEmail,
      fmtDate(searchStartDate),
      fmtDate(searchEndDate)
    );

    // Build busy intervals per day
    const busyByDay = new Map();
    for (const t of assigned) {
      if (Number(t.task_id) === Number(req.body.excludeTaskId)) continue;
      if (t.task_all_day === 1) continue;
      const first = toYMD(t.task_start_date);
      const last = toYMD(t.task_end_date) || first;
      // A typed address without coordinates still requires a trip.
      let loc = t.location_id || t.custom_location_address ? { lat: null, lng: null } : null;
      if (
        t.custom_location_latitude != null &&
        t.custom_location_longitude != null
      ) {
        loc = {
          lat: Number(t.custom_location_latitude),
          lng: Number(t.custom_location_longitude),
        };
      } else if (t.location_latitude != null && t.location_longitude != null) {
        loc = {
          lat: Number(t.location_latitude),
          lng: Number(t.location_longitude),
        };
      }

      const from = fmtDate(searchStartDate) > first ? fmtDate(searchStartDate) : first;
      const until = fmtDate(searchEndDate) < last ? fmtDate(searchEndDate) : last;
      for (let day = dayKey(from); fmtDate(day) <= until; day = addDays(day, 1)) {
        const key = fmtDate(day);
        const start = t.task_all_day || key !== first ? 0 : parseHHMM(t.task_start_time);
        const end = t.task_all_day || key !== last ? 1440 : parseHHMM(t.task_end_time);
        if (end <= start) continue;
        if (!busyByDay.has(key)) busyByDay.set(key, []);
        busyByDay.get(key).push({ start, end, loc, buffer: parseHHMM(t.task_buffertime ?? user.defult_buffer) });
      }
    }

    // Merge overlapping intervals per day to simplify gaps
    for (const [dStr, arr] of busyByDay) {
      arr.sort((a, b) => a.start - b.start);
      const merged = [];
      for (const iv of arr) {
        if (!merged.length || iv.start > merged[merged.length - 1].end) {
          merged.push({ ...iv, entryLoc: iv.loc });
        } else {
          const lastBusy = merged[merged.length - 1];
          if (iv.end >= lastBusy.end) {
            lastBusy.end = iv.end;
            lastBusy.loc = iv.loc || lastBusy.loc;
          }
        }
      }
      busyByDay.set(dStr, merged);
    }

    // Candidate location for the new task
    let candidateLoc = null;
    const candLat = customLat ?? customCoords?.lat;
    const candLng = customLng ?? customCoords?.lng;
    if (candLat != null && candLng != null) {
      candidateLoc = { lat: Number(candLat), lng: Number(candLng) };
    } else if (locationId) {
      const loc = await locationRepo.getUserLocationById(
        userEmail,
        Number(locationId)
      );
      if (loc && loc.lat != null && loc.lng != null) {
        candidateLoc = { lat: Number(loc.lat), lng: Number(loc.lng) };
      }
    }

    if (!candidateLoc && (locationId || customAddress?.trim())) {
      return res.status(422).json({ success: false, message: "Select an address suggestion to calculate travel time." });
    }

    // Iterate through dates in window and collect suggestions
    const results = [];
    let d = new Date(searchStartDate);
    const last = addDays(searchEndDate, 1);
    const todayCutoff = nowMin + minLeadMin;

    while (d < last && results.length < offset + limit + 6) {
      const dateStr = fmtDate(d);

      // Daily working bounds
      let dayStartMin = parseHHMM(dayStart.slice(0, 5));
      let dayEndMin = parseHHMM(dayEnd.slice(0, 5));

      // Unix timestamp (seconds) at this day’s midnight
      // Add minutes to it to get exact departure times for the travel API
      const y = d.getFullYear(),
        m = d.getMonth(),
        dd = d.getDate();
      const dayEpochSec = Math.floor(
        new Date(y, m, dd, 0, 0, 0).getTime() / 1000
      );

      // If dueDate==this date and we have a dueTime, limit the end of working window
      if (dueDateYMD && dateStr === dueDateYMD && endTimeLimitMin != null) {
        dayEndMin = Math.min(dayEndMin, endTimeLimitMin);
      }

      // For "today", enforce minimal lead time and align to step grid
      if (dateStr === todayStr) {
        dayStartMin = Math.max(dayStartMin, nowMin + minLeadMin);
        if (dayStartMin >= dayEndMin) {
          d = addDays(d, 1);
          continue;
        }
      }

      // Only if day's window can fit the task
      if (dayEndMin - dayStartMin >= needMin) {
        const busyWithLoc = busyByDay.get(dateStr) || [];
        let free = await buildFreeWithTravelAsync(
          busyWithLoc,
          dayStartMin,
          dayEndMin,
          needMin,
          bufMin,
          candidateLoc,
          stepMin,
          3,
          user.travel_mode || "driving",
          dayEpochSec,
          defaultStartLoc
        );

        // For today: remove slots that start before cutoff
        if (dateStr === todayStr)
          free = free.filter((f) => f.start >= todayCutoff);

        // Append to results
        for (const f of free) {
          results.push({
            startDate: dateStr,
            endDate: dateStr,
            startTime: toHHMM(f.start),
            endTime: toHHMM(f.end),
            travelNote: f.travelNote,
            meta: f.meta, // "+<fromA>m / +<toB>m [src1,src2]"
          });
          if (results.length >= offset + limit) break;
        }
      }

      if (results.length >= offset + limit) break;
      d = addDays(d, 1);
    }

    // Apply offset/limit pagination
    return res.json({
      success: true,
      data: results.slice(offset, offset + limit),
    });
  } catch (err) {
    console.error("getSuggestions error:", err.stack || err);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
