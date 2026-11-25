// components/mainPageComponents/calendarMain/CalendarMain.jsx
import React, { useState } from "react";
import { Calendar, dateFnsLocalizer } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import "react-big-calendar/lib/css/react-big-calendar.css";
import TaskPopup from "../taskPopup/TaskPopup";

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

export default function CalendarMain({
  userEmail,
  tasks,
  fetchTasks,
  userCategories,
  userLocations,
  onSelectTask,
  onCreateTask,
  date,
  onDateChange,
}) {
  //State
  const [currentView, setCurrentView] = useState("week");

  //Style customizer for events
  const eventStyleGetter = (event) => {
    const colors = event.categories?.map((c) => c.color) || ["#ccc"];
    const background =
      colors.length > 1
        ? `linear-gradient(90deg, ${colors.join(",")})`
        : colors[0];
    return {
      style: {
        background,
        border: "none",
        color: "#000",
        fontWeight: "bold",
        borderRadius: "6px",
      },
    };
  };

  //When an existing task is selected from the calendar
  const handleSelectEvent = (event) => {
    onSelectTask?.(event.raw || event);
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

  //Callback after saving a task
  const onSave = async () => {
    await fetchTasks();
  };

  // Wire the toolbar navigation to your date state
  const handleNavigate = (newDate, view, action) => {
    if (action === "TODAY") onDateChange?.(new Date());
    else onDateChange?.(newDate);
  };

  return (
    <div style={{ height: "calc(100vh - 100px)", padding: "20px" }}>
      <Calendar
        localizer={localizer}
        events={tasks}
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
