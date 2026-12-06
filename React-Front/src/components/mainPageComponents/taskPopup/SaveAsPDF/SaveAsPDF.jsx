// components/mainPageComponents/taskPopup/SaveAsPDF/SaveAsPDF.jsx
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { printDocument } from "../../../printDocument";

//Small format helpers (keep UI-friendly values)
function toInputDateString(date) {
  if (!date) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function hhmm(str) {
  if (!str) return "";
  //  Accept HH:MM or HH:MM:SS; output HH:MM
  if (/^\d{1,2}:\d{2}$/.test(str)) return str.padStart(5, "0");
  if (/^\d{2}:\d{2}:\d{2}$/.test(str)) return str.slice(0, 5);
  return str;
}

// A “waiting” task is identified by having due fields but no start fields
function isWaitingTask(task) {
  return !!(
    task?.task_duedate &&
    !task?.task_start_date &&
    !task?.task_start_time
  );
}

// Resolve category display names from selected IDs
function categoryNames(selectedIds, userCategories) {
  const set = new Set((selectedIds || []).map(String));
  const names = (userCategories || [])
    .filter((c) => set.has(String(c.category_id)))
    .map((c) => c.name);
  return names.length ? names.join(", ") : "";
}

// Build a readable location string using either custom address or a favorite
function resolveLocationString(task, userLocations) {
  if (task?.custom_location_address) {
    return task.custom_location_address;
  }
  if (task?.location_id) {
    const loc = (userLocations || []).find(
      (l) => String(l.location_id) === String(task.location_id)
    );
    if (loc?.address) return loc.address;
    if (loc?.location_address) return loc.location_address;
    if (loc?.location_name) return loc.location_name;
  }
  return "";
}

export default function SaveAsPDF({
  task,
  userCategories = [],
  userLocations = [],
  className,
}) {
  // Disable button when we don’t have a persistent task to export
  const disabled = !task || !task.task_id;

  const handleDownload = () => {
    if (disabled) return;

    const title = task.task_title || "Task";

    // Decide which fields to render based on task type
    const waiting = isWaitingTask(task);

    // Build rows for the table: [["Field", "Value"], ...]
    const rows = [];

    // Type
    rows.push([
      "Type",
      waiting ? "Waiting (due task)" : "Assigned (scheduled)",
    ]);

    // Dates/times: assigned vs waiting
    if (!waiting) {
      rows.push([
        "Start Date",
        toInputDateString(task?.task_start_date) || "-",
      ]);
      rows.push([
        "End Date",
        toInputDateString(task?.task_end_date) ||
          toInputDateString(task?.task_start_date) ||
          "-",
      ]);
      if (!task.task_all_day) {
        rows.push(["Start Time", hhmm(task.task_start_time) || "-"]);
        rows.push(["End Time", hhmm(task.task_end_time) || "-"]);
      }
    } else {
      rows.push(["Due Date", toInputDateString(task?.task_duedate) || "-"]);
      rows.push(["Due Time", hhmm(task?.task_duetime) || "-"]);
    }

    // Core fields (duration, all-day, repeat)
    if (task?.task_all_day) {
      const start = toInputDateString(task.task_start_date);
      const end = toInputDateString(task.task_end_date) || start;
      const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
      rows.push(["Duration", days + (days === 1 ? " day" : " days")]);
      rows.push(["Blocks time on calendar", task.blocks_time ? "Yes" : "No"]);
    } else {
      let displayDuration = hhmm(task?.task_duration) || "-";
      if (!waiting && task.task_start_time && task.task_end_time) {
        const start = new Date(toInputDateString(task.task_start_date) + "T" + task.task_start_time);
        const end = new Date(toInputDateString(task.task_end_date) + "T" + task.task_end_time);
        const minutes = Math.round((end - start) / 60000);
        if (Number.isFinite(minutes) && minutes >= 0) {
          displayDuration = Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
        }
      }
      rows.push(["Duration", displayDuration]);
    }
    rows.push(["All Day", task?.task_all_day ? "Yes" : "No"]);

    const repeatStr =
      task?.task_repeat && task.task_repeat !== "none"
        ? `${task.task_repeat}${
            task?.repeat_until
              ? ` (until ${toInputDateString(task.repeat_until)})`
              : ""
          }`
        : "No";
    rows.push(["Repeat", repeatStr]);

    // Categories: support multiple shapes (objects / ids / single id)
    let catDisplay = "";
    if (Array.isArray(task?.categories) && task.categories.length) {
      catDisplay = task.categories
        .map((c) => c.name ?? c.category_name ?? c.categoryId ?? c)
        .join(", ");
    } else if (Array.isArray(task?.category_ids) && task.category_ids.length) {
      catDisplay = categoryNames(task.category_ids, userCategories);
    } else if (task?.category_id) {
      catDisplay = categoryNames([task.category_id], userCategories);
    }
    rows.push(["Categories", catDisplay || "-"]);

    // Location, Notes, Buffer
    rows.push(["Location", resolveLocationString(task, userLocations) || "-"]);
    rows.push(["Notes", task?.task_note || "-"]);
    const buffer = task?.buffer_time || task?.task_buffertime || "";
    const bufferHHMM = hhmm(buffer);
    rows.push(["Buffer Time", bufferHHMM || "-"]);

    const markup = renderToStaticMarkup(
      <html lang="en"><head><meta charSet="utf-8" /><title>{title}</title>
        <style>{`
          @page { size: A4; margin: 18mm; }
          body { font: 11pt/1.5 Arial, sans-serif; color: #192338; }
          h1 { font-size: 20pt; overflow-wrap: anywhere; }
          table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          th, td { padding: 2mm; border-bottom: 1px solid #ddd; vertical-align: top; overflow-wrap: anywhere; }
          th { width: 32%; text-align: left; }
          td { white-space: pre-wrap; text-align: start; }
        `}</style>
      </head><body>
        <h1 dir="auto">{title}</h1>
        <table><tbody>{rows.map(([label, value]) =>
          <tr key={label}><th scope="row">{label}</th><td dir="auto">{value}</td></tr>
        )}</tbody></table>
      </body></html>
    );
    printDocument(markup, "Print task");
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={disabled}
      className={className}
    >
      Export task as PDF
    </button>
  );
}
