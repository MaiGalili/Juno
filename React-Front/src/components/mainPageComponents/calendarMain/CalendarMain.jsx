// components/mainPageComponents/calendarMain/CalendarMain.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay, startOfMonth, endOfMonth, endOfWeek, startOfDay, addDays } from "date-fns";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { calendarWithTravel, useTravel } from "../travel";

// Locale configuration for the calendar (English - US)
const locales = {
  "en-US": require("date-fns/locale/en-US"),
};

// Setup the localizer using date-fns functions
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 0 }),
  getDay,
  locales,
});

function DateHeading({ label }) {
  return <span>{label}</span>;
}

function EventTitle({ event }) {
  return event.travelLabel || event.title;
}

export default function CalendarMain({
  userEmail,
  tasks,
  userCategories,
  userLocations,
  userSettings,
  onSelectTask,
  onCreateTask,
  date,
  onDateChange,
}) {
  //State
  const [currentView, setCurrentView] = useState("week");

  const calendarElement = useRef(null);
  useEffect(() => {
    const month = calendarElement.current?.querySelector(".rbc-month-view");
    if (month) {
      // Expose the date row and each event row separately, including overflow links.
      const labelRows = () => {
        for (const content of month.querySelectorAll(".rbc-month-row .rbc-row-content")) {
          content.setAttribute("role", "presentation");
          for (const row of content.querySelectorAll(".rbc-row")) {
            row.setAttribute("role", "row");
            for (const cell of row.children) {
              cell.setAttribute("role", "cell");
              const width = parseFloat(cell.style.flexBasis || cell.style.maxWidth);
              if (width > 0) cell.setAttribute("aria-colspan", String(Math.max(1, Math.round(width * 7 / 100))));
            }
          }
        }
      };
      labelRows();
      const observer = new MutationObserver(labelRows);
      observer.observe(month, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    const grid = calendarElement.current?.querySelector(".rbc-time-view");
    if (!grid) return;
    // The library renders timed views as columns with buttons, including on empty days.
    const hours = grid.querySelector(".rbc-time-content");
    if (hours) {
      hours.tabIndex = 0;
      hours.setAttribute("role", "region");
      hours.setAttribute("aria-label", "Calendar hours");
    }
    const allDay = grid.querySelector(".rbc-allday-cell");
    if (allDay) {
      allDay.setAttribute("role", "group");
      allDay.setAttribute("aria-label", "All-day events");
      allDay.querySelector(".rbc-row-content")?.removeAttribute("role");
    }
  }, [currentView, date]);

  const visibleTasks = useMemo(() => {
    const first = currentView === "month" ? startOfWeek(startOfMonth(date)) :
      currentView === "week" ? startOfWeek(date) : startOfDay(date);
    const last = currentView === "month" ? addDays(startOfDay(endOfWeek(endOfMonth(date))), 1) :
      addDays(first, currentView === "week" ? 7 : 1);
    return tasks.filter(t => t.start && t.end && t.start < last && t.end > first);
  }, [tasks, currentView, date]);
  const { trips } = useTravel(visibleTasks, userLocations, userSettings);
  const events = calendarWithTravel(visibleTasks, trips);

  //Style customizer for events
  const eventStyleGetter = (event) => {
    if (event.travelTo) return { style: { background: "#e4effa", border: "1px dashed #34648b", color: "#173b59", display: "flex", flexDirection: "column-reverse", justifyContent: "flex-end" } };
    const colors = (event.categories || []).map(category => category.color).filter(Boolean);
    const accent = colors[0] || "#786990";
    const stripe = colors.length > 1
      ? `linear-gradient(to bottom, ${colors.join(",")})`
      : `linear-gradient(${accent}, ${accent})`;
    return {
      style: {
        background: `${stripe} left / 5px 100% no-repeat, #f4f1f8`,
        border: "1px solid #d7d2df",
        paddingLeft: "7px",
        color: "#241e30",
        fontWeight: "bold",
        borderRadius: "6px",
      },
    };
  };

  //When an existing task is selected from the calendar
  const handleSelectEvent = (event) => {
    const task = event.travelTo || event;
    onSelectTask?.(task.raw || task);
  };

  //When a time slot is selected (for creating a new task)
  const handleSelectSlot = (slotInfo) => {
    const { start, end, slots } = slotInfo;
    const allDay = currentView === "month" || (start.getHours() === 0 && end.getHours() === 0 && +end - +start > 3600000);
    const lastDay = allDay && slots?.length ? slots[slots.length - 1] : end;
    onCreateTask?.({
      task_start_date: format(slotInfo.start, "yyyy-MM-dd"),
      task_end_date: format(lastDay, "yyyy-MM-dd"),
      task_all_day: allDay,
      task_start_time: allDay ? "" : format(start, "HH:mm"),
      task_end_time: allDay ? "" : format(end, "HH:mm"),
    });
  };


  // Wire the toolbar navigation to your date state
  const handleNavigate = (newDate, view, action) => {
    if (action === "TODAY") onDateChange?.(new Date());
    else onDateChange?.(newDate);
  };

  return (
    <div ref={calendarElement} style={{ height: "calc(100vh - 100px)", padding: "20px" }}>
      <Calendar
        localizer={localizer}
        events={events}
        components={{ event: EventTitle, week: { header: DateHeading }, day: { header: DateHeading } }}
        dayLayoutAlgorithm="no-overlap"
        formats={{ eventTimeRangeFormat: ({ start, end }, culture, loc) => loc.format(start, "HH:mm", culture) + "-" + loc.format(end, "HH:mm", culture) }}
        startAccessor="start"
        endAccessor="end"
        views={["day", "week", "month"]}
        // controlled pieces:
        view={currentView}
        onView={setCurrentView}
        date={date}
        onNavigate={handleNavigate}
        //
        selectable
        style={{ height: "100%" }}
        eventPropGetter={eventStyleGetter}
        onSelectEvent={handleSelectEvent}
        onSelectSlot={handleSelectSlot}
      />
    </div>
  );
}
