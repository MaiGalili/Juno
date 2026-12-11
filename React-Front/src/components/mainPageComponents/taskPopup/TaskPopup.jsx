import CalendarDateInput from "../../CalendarDateInput";
import ModalFrame from "../../ModalFrame.jsx";
//components/mainPageComponents/taskPopup/TaskPopup.jsx
import React, { useState, useEffect } from "react";
import styles from "./taskPopup.module.css";
import ConfirmModal from "../../ConfirmModal";
import AddressInput from "../sidebar/locations/AddressInput";
import RepeatActionPopup from "./RepeatActionPopup/RepeatActionPopup";
import TaskSuggestionsPanel from "./taskSuggestionsPanel/TaskSuggestionsPanel";
import TravelPreview from "./TravelPreview";
import SaveAsPDF from "./SaveAsPDF/SaveAsPDF";

const UI_LOCALE = "en-GB";

export default function TaskPopup({
  mode = "create",
  task = null,
  onSave,
  onClose,
  userCategories = [],
  userLocations = [],
  fetchTasks,
  tasks = [],
  userEmail,
}) {
  const isEdit = mode === "edit" || !!task?.task_id;

  // User settings (defaults)
  const [userSettings, setUserSettings] = useState({
    defult_buffer: "00:10:00",
    start_day_time: "08:00:00",
    end_day_time: "21:00:00",
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  // Form state (covers both assigned & waiting fields)
  const [title, setTitle] = useState("");
  const [blocksTime, setBlocksTime] = useState(false);
  const [finding, setFinding] = useState(Boolean(task?.task_duedate));
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [duration, setDuration] = useState("");
  const [durationDraft, setDurationDraft] = useState(null);
  const [note, setNote] = useState("");
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [bufferTime, setBufferTime] = useState("00:10");
  const [locationId, setLocationId] = useState("");
  const [customAddress, setCustomAddress] = useState("");
  const [customCoords, setCustomCoords] = useState({ lat: null, lng: null });
  const [useFavorite, setUseFavorite] = useState(true);
  const [taskRepeat, setTaskRepeat] = useState("none");
  const [repeatUntil, setRepeatUntil] = useState("");

  //  UI feedback / confirmation / series-scope controls
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [statusType, setStatusType] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmLabel, setConfirmLabel] = useState("");
  const [confirmMessage, setConfirmMessage] = useState("");
  const [showRepeatPopup, setShowRepeatPopup] = useState(false);
  const [repeatPopupAction, setRepeatPopupAction] = useState(""); // "delete" or "edit"

  // A task belongs to a series if it has series_id and task_repeat !== 'none'
  const isRepeatingTask = !!(
    task?.series_id &&
    task?.task_repeat &&
    task.task_repeat !== "none"
  );


  // Keep location inputs mutually exclusive: favorite OR custom
  useEffect(() => {
    if (useFavorite) {
      setCustomAddress("");
      setCustomCoords({ lat: null, lng: null });
    } else {
      setLocationId("");
    }
  }, [useFavorite]);

  // Load user defaults (buffer/day times)
  useEffect(() => {
    async function fetchSettings() {
      try {
        const res = await fetch("/api/users/settings", {
          credentials: "include",
        });
        const data = await res.json();
        if (data.success) {
          setUserSettings({
            ...data,
            defult_buffer: hhmmFromHHMMSS(data.defult_buffer) || "00:10",
            start_day_time: data.start_day_time || "08:00:00",
            end_day_time: data.end_day_time || "21:00:00",
          });
        }
        setSettingsLoaded(true);
      } catch (err) {
        setSettingsLoaded(true);
      }
    }
    fetchSettings();
  }, []);

  // Reset form when switching between create/edit or when task changes
  // Also maps existing task shape to form fields (including categories & location)
  useEffect(() => {
    setFinding(Boolean(task?.task_duedate));
    if (!isEdit) {
      // Fresh form for create
      setBlocksTime(false);
      setTitle("");
      setAllDay(Boolean(task?.task_all_day));
      setStartDate(task?.task_start_date || "");
      setEndDate(task?.task_end_date || "");
      setStartTime(task?.task_start_time || "");
      setEndTime(task?.task_end_time || "");
      setDuration("");
      setNote("");
      setSelectedCategories([]);
      setDueDate("");
      setDueTime("");
      setBufferTime(userSettings.defult_buffer || "00:10");
      setLocationId("");
      setCustomAddress("");
      setCustomCoords({ lat: null, lng: null });
      setUseFavorite(true);
      setTaskRepeat("none");
      setRepeatUntil("");
    } else {
      // Fill from existing task
      setBlocksTime(Boolean(task?.blocks_time));
      setTitle(task?.task_title || "");
      setNote(task?.task_note || "");
      setDuration(task?.task_duration || "");
      setTaskRepeat(task?.task_repeat || "none");
      setRepeatUntil(toInputDateString(task?.repeat_until));

      // Categories
      if (Array.isArray(task?.categories)) {
        setSelectedCategories(
          task.categories.map((c) => String(c.category_id))
        );
      } else if (Array.isArray(task?.category_ids)) {
        setSelectedCategories(task.category_ids.map(String));
      } else if (task?.category_id) {
        setSelectedCategories([String(task.category_id)]);
      } else {
        setSelectedCategories([]);
      }

      // Buffer time
      const bufferRaw = task?.buffer_time || task?.task_buffertime || "";
      setBufferTime(hhmmFromHHMMSS(bufferRaw) || "00:10");

      // Decide UI by presence of due date (waiting) vs start/end (assigned)
      if (
        task?.task_duedate !== undefined &&
        task?.task_duedate !== null &&
        task?.task_duedate !== ""
      ) {
        // Waiting task
        setDueDate(task.task_duedate || "");
        setDueTime((task.task_duetime || "").slice(0, 5));
        setStartDate("");
        setEndDate("");
        setStartTime("");
        setEndTime("");
        setAllDay(false);
      } else {
        //Assigned task
        setDueDate("");
        setDueTime("");
        setStartDate(task?.task_start_date || "");
        setEndDate(task?.task_end_date || "");
        setStartTime(task?.task_start_time || "");
        setEndTime(task?.task_end_time || "");
        setAllDay(task?.task_all_day || false);
      }
      //Location
      if (task?.location_id && !task?.custom_location_address) {
        setUseFavorite(true);
        setLocationId(String(task.location_id));
        setCustomAddress("");
        setCustomCoords({ lat: null, lng: null });
      } else if (task?.custom_location_address) {
        setUseFavorite(false);
        setCustomAddress(task.custom_location_address);
        setCustomCoords({
          lat: task?.custom_location_latitude ?? null,
          lng: task?.custom_location_longitude ?? null,
        });
        setLocationId("");
      } else {
        setUseFavorite(true);
        setLocationId("");
        setCustomAddress("");
        setCustomCoords({ lat: null, lng: null });
      }
    }
  }, [task, isEdit, userSettings]);

  // Auto calculate fields
  useEffect(() => {
    if (startDate && !endDate) setEndDate(startDate);
    if (allDay) {
      setStartTime("00:00");
      setEndTime("00:00");
      setDuration("");
      return;
    }
    // if only one of (start time, end time, duration) is missing: compute it
    if (startTime && endTime) {
      const mins = startDate && endDate
        ? (new Date(endDate + "T" + endTime) - new Date(startDate + "T" + startTime)) / 60000
        : toTime(endTime) - toTime(startTime);
      setDuration(mins >= 0 ? fromMinutes(mins) : "");
    }
    if (startTime && duration && !endTime) {
      if (startDate) {
        const end = new Date(+new Date(startDate + "T" + startTime) + toTime(duration) * 60000);
        setEndDate(toInputDateString(end));
        setEndTime(fromMinutes(end.getHours() * 60 + end.getMinutes()));
      } else setEndTime(fromMinutes((toTime(startTime) + toTime(duration)) % 1440));
    }
    if (endTime && duration && !startTime) {
      const startMins = toTime(endTime) - toTime(duration);
      if (endDate || startDate) {
        const start = new Date(+new Date((endDate || startDate) + "T" + endTime) - toTime(duration) * 60000);
        setStartDate(toInputDateString(start));
        setStartTime(fromMinutes(start.getHours() * 60 + start.getMinutes()));
      } else if (startMins >= 0) setStartTime(fromMinutes(startMins));
    }
  }, [
    allDay,
    userSettings.start_day_time,
    userSettings.end_day_time,
    startDate,
    endDate,
    startTime,
    endTime,
    duration,
    statusMessage,
  ]);

  function changeScheduleMode(find) {
    if (finding === find) return;
    setFinding(find);
    setError("");
    if (find) {
      setDueDate(startDate);
      setAllDay(false);
      setStartDate(""); setEndDate("");
      setStartTime(""); setEndTime("");
    } else {
      setStartDate(dueDate);
      setDueDate(""); setDueTime("");
    }
  }

  // Time helpers
  const toTime = (str) => {
    if (!str) return 0;
    const [h, m] = str.split(":").map(Number);
    return h * 60 + m;
  };

  const fromMinutes = (mins) => {
    const h = Math.floor(mins / 60)
      .toString()
      .padStart(2, "0");
    const m = (mins % 60).toString().padStart(2, "0");
    return `${h}:${m}`;
  };

  function hhmmFromHHMMSS(str) {
    if (!str) return "";
    if (/^\d{1,2}:\d{2}$/.test(str)) return str.padStart(5, "0");
    if (/^\d{2}:\d{2}:\d{2}$/.test(str)) return str.slice(0, 5);
    return "";
  }

  const toHHMMSS = (t) => (t ? (t.split(":").length === 2 ? `${t}:00` : t) : null);
  const toIntArray = (arr) =>
    Array.isArray(arr) ? arr.map((x) => Number(x)) : [];

  function toInputDateString(date) {
    if (!date) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const d = new Date(date);
    if (!isNaN(d.getTime())) {
      const month = (d.getMonth() + 1).toString().padStart(2, "0");
      const day = d.getDate().toString().padStart(2, "0");
      return `${d.getFullYear()}-${month}-${day}`;
    }
    return "";
  }

  // Derived flags used for rendering and update logic
  const isAssignedUI = React.useMemo(() => {
    return !!(
      task?.task_start_date ||
      task?.task_start_time ||
      task?.task_end_time
    );
  }, [task]);

  const dayCount = (Date.parse(toInputDateString(endDate)) - Date.parse(toInputDateString(startDate))) / 86400000 + 1;

  // Validation
  const validate = () => {
    if (durationDraft !== null && !/^\d{1,3}:[0-5]\d$/.test(durationDraft)) return "Enter duration in hours and minutes (HH:MM).";
    if (!allDay && duration && toTime(duration) === 0) return "Duration must be greater than zero.";
    if (finding && isRepeatingTask) return "Choose a suggested time to reschedule this recurring task.";
    if (!finding && !allDay && (!startTime || !endTime)) return "Enter a start or end time and the duration.";
    if (!startDate && !dueDate) return "Please select a date or due date.";
    if (startDate && endDate && (endDate < startDate || (!allDay && startTime && endTime && !duration)))
      return "The end must be on or after the start.";
    if (!allDay && !duration && !(startTime && endTime))
      return "Please provide duration or start and end time.";
    if (note.length > 160) return "Note cannot exceed 160 characters.";
    return "";
  };

  // HandleSubmit
  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationMessage = validate();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    await handleSave();
  };

  // CLEAR FORM
  const clearFields = () => {
    setTitle("");
    setBlocksTime(false);
    setAllDay(false);
    setStartDate("");
    setEndDate("");
    setStartTime("");
    setEndTime("");
    setDuration("");
    setNote("");
    setSelectedCategories([]);
    setLocationId("");
    setDueDate("");
    setDueTime("");
    setBufferTime("00:10");
    setError("");
  };

  // ACTIONS
  //Show confirmation modal for delete
  const handleDelete = () => {



    if (!task?.task_id) return;
    if (isRepeatingTask) {
      setRepeatPopupAction("delete");
      setShowRepeatPopup(true);
    } else {
      setConfirmLabel("Delete task");
      setConfirmMessage(`Delete “${task.task_title}” (${toInputDateString(task.task_start_date || task.task_duedate)})?`);
      setConfirmAction(() => handleDeleteConfirmed);
    }
  };

  //Show confirmation modal for update
  const handleUpdate = () => {
    if (!task?.task_id) return;
    const message = validate();
    if (message) {
      setError(message);
      return;
    }
    if (isRepeatingTask) {
      setRepeatPopupAction("edit");
      setShowRepeatPopup(true);
    } else {
      setConfirmLabel("Save changes");
      setConfirmMessage("Are you sure you want to save changes?");
      setConfirmAction(() => handleUpdateConfirmed);
    }
  };

  const handleRepeatPopupSelect = (scope) => {
    setShowRepeatPopup(false);
    if (repeatPopupAction === "delete") {
      handleDeleteConfirmed(scope); // Pass the scope fordelete logic
    } else if (repeatPopupAction === "edit") {
      handleUpdateConfirmed(scope); // Pass the scope for update logic
    }
  };

  //Delete task
  const handleDeleteConfirmed = async (scope = "ONE") => {
    setConfirmAction(null);
    try {
      const res = await fetch(
        `http://localhost:8801/api/tasks/delete/${task.task_id}?scope=${scope}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );
      const result = await res.json();

      if (result.success) {
        await fetchTasks();
        onSave?.(result);
        onClose?.();
      } else {
        setStatusMessage(result.message || "Failed to delete task");
        setStatusType("error");
      }
    } catch (err) {
      setStatusMessage("Error while deleting task");
      setStatusType("error");
    }
  };

  //Update task
  const handleUpdateConfirmed = async (scope = "ONE") => {
    setConfirmAction(null);
    try {
      const isWaitingTask =
        task?.task_duedate != null && task.task_duedate !== "";
      const hasStartFields = !!(startDate && startTime && endTime);

      // Assigned -> Waiting convert (edit): create waiting, then delete the old assigned
      const wantsConvertToWaiting =
        isEdit &&
        isAssignedUI &&
        !!dueDate &&
        !startDate &&
        !startTime &&
        !endTime;

      if (wantsConvertToWaiting) {
        const convertBody = {
          title,
          duration: toHHMMSS(duration),
          note,
          category_ids: toIntArray(selectedCategories),
          location_id: useFavorite ? locationId || null : null,
          custom_location_address: !useFavorite ? customAddress : null,
          custom_location_latitude: !useFavorite ? customCoords.lat : null,
          custom_location_longitude: !useFavorite ? customCoords.lng : null,
          buffer_time: toHHMMSS(bufferTime),
          due_date: dueDate || null,
          due_time: dueTime || null,
        };

        const createRes = await fetch(`http://localhost:8801/api/tasks/assigned/${task.task_id}/move-to-waiting`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          credentials: "include", body: JSON.stringify(convertBody),
        });
        const createJson = await createRes.json();
        if (createRes.ok && createJson?.success) {
          await fetchTasks();
          onSave?.(createJson);
          onClose?.();
          return;
        }

        setStatusMessage(
          createJson?.message ||
            "Failed to convert assigned task to waiting task"
        );
        setStatusType("error");
        return;
      }

      // Waiting -> Assigned promote
      if (isWaitingTask && hasStartFields) {
        const promoteBody = {
          all_day: allDay,
          blocks_time: allDay && blocksTime,
          start_date: startDate,
          end_date: endDate || startDate,
          start_time: startTime,
          end_time: endTime,
          duration: toHHMMSS(duration),
          buffer_time: toHHMMSS(bufferTime),
          title,
          note,
          category_ids: toIntArray(selectedCategories),
          location_id: useFavorite ? locationId || null : null,
          custom_location_address: !useFavorite ? customAddress : null,
          custom_location_latitude: !useFavorite ? customCoords.lat : null,
          custom_location_longitude: !useFavorite ? customCoords.lng : null,
          due_date: dueDate || null,
          due_time: dueTime || null,
          task_repeat: taskRepeat,
          repeat_until: repeatUntil || null,
        };

        const res = await fetch(
          `http://localhost:8801/api/tasks/waiting/${task.task_id}/assign`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(promoteBody),
          }
        );

        let result;
        try {
          result = await res.json();
        } catch (_) {
          result = { success: false };
        }

        if (res.ok && result?.success) {
          await fetchTasks();
          onSave?.(result);
          onClose?.();
          return;
        }

        setStatusMessage(result?.message || "Failed to assign waiting task");
        setStatusType("error");
        return;
      }

      // Regular update
      const scopeParam =
        typeof scope === "string" ? scope : (scope && scope.value) || "ONE";

      const endpoint = isWaitingTask
        ? `http://localhost:8801/api/tasks/update/waiting/${task.task_id}`
        : `http://localhost:8801/api/tasks/update/assigned/${
            task.task_id
          }?scope=${encodeURIComponent(scopeParam)}`;

      const payload = isWaitingTask
        ? {
            title,
            duration: toHHMMSS(duration),
            note,
            category_ids: toIntArray(selectedCategories),
            location_id: useFavorite ? locationId || null : null,
            custom_location_address: !useFavorite ? customAddress : null,
            custom_location_latitude: !useFavorite ? customCoords.lat : null,
            custom_location_longitude: !useFavorite ? customCoords.lng : null,
            due_date: dueDate || null,
            due_time: dueTime || null,
            buffer_time: toHHMMSS(bufferTime),
            task_repeat: taskRepeat,
            repeat_until: repeatUntil !== toInputDateString(task?.repeat_until) || taskRepeat !== task?.task_repeat ? repeatUntil || null : undefined,
          }
        : {
            title,
            all_day: allDay,
            blocks_time: allDay && blocksTime,
            start_date: startDate,
            end_date: endDate,
            start_time: startTime,
            end_time: endTime,
            duration: toHHMMSS(duration),
            note,
            category_ids: toIntArray(selectedCategories),
            location_id: useFavorite ? locationId || null : null,
            custom_location_address: !useFavorite ? customAddress : null,
            custom_location_latitude: !useFavorite ? customCoords.lat : null,
            custom_location_longitude: !useFavorite ? customCoords.lng : null,
            buffer_time: toHHMMSS(bufferTime),
            task_repeat: taskRepeat,
            repeat_until: repeatUntil !== toInputDateString(task?.repeat_until) || taskRepeat !== task?.task_repeat ? repeatUntil || null : undefined,
          };

      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const result = await res.json();

      if (result.success) {
        await fetchTasks();
        onSave?.(result);
        onClose?.();
      } else {
        setStatusMessage(result.message || "Failed to update task");
        setStatusType("error");
      }
    } catch (err) {
      setStatusMessage("Error while updating task");
      setStatusType("error");
    }
  };

  // Create or update based on mode/fields
  const handleSave = async () => {
    const validationMessage = validate();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    const payload = {
      title: title || "Title",
      all_day: allDay,
      blocks_time: allDay && blocksTime,
      start_date: startDate,
      end_date: endDate || startDate,
      start_time: startTime,
      end_time: endTime,
      duration: toHHMMSS(duration),
      task_repeat: taskRepeat,
      repeat_until: repeatUntil || null,
      note,
      category_ids: toIntArray(selectedCategories),
      due_date: dueDate || null,
      due_time: dueTime || null,
      buffer_time: toHHMMSS(bufferTime),
      location_id: useFavorite ? locationId || null : null,
      custom_location_address: !useFavorite ? customAddress : null,
      custom_location_latitude: !useFavorite ? customCoords.lat : null,
      custom_location_longitude: !useFavorite ? customCoords.lng : null,
    };

    const isWaitingTask = finding;
    const endpoint = isEdit
      ? `http://localhost:8801/api/tasks/${task.task_id}`
      : isWaitingTask
      ? "http://localhost:8801/api/tasks/create/waiting"
      : "http://localhost:8801/api/tasks/create/assigned";

    const method = isEdit ? "PUT" : "POST";

    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const result = await res.json();


      if (result.success) {
        onSave?.(result);
        if (mode === "create") clearFields();
        setStatusMessage(
          result.waitingListFull
            ? "Waiting list is now full."
            : "Task saved successfully."
        );

        setStatusType("success");
        // Close immediately (or after notice if waiting list got filled)
        if (result.waitingListFull) {
          setTimeout(() => {
            onClose?.();
          }, 2000);
        } else {
          onClose?.();
        }
      } else {
        if (result.errorType === "WAITING_LIST_FULL") {
          setStatusMessage(
            "Waiting list is full. Cannot add new waiting task."
          );
          setStatusType("error");
        } else {
          setStatusMessage(result.message || "Failed to save task");
          setStatusType("error");
        }
      }
    } catch (err) {
      setStatusMessage("Error while saving task");
      setStatusType("error");
    }
  };

  return (
    <ModalFrame label={isEdit ? "Edit task" : "Create task"} onClose={onClose}>
    <div className={styles.popupWrapper} lang={UI_LOCALE}>
      <div className={styles.popup}>
        <h2>{isEdit ? "Edit Task" : "Create Task"}</h2>
        {isEdit && <details className={styles.more}><summary aria-label="More task actions">···</summary>                    {/* Export current task to PDF */}
                    <SaveAsPDF
                      task={task}
                      userCategories={userCategories}
                      userLocations={userLocations}
                      className={styles.secondaryButton}
                    />
</details>}
        {!settingsLoaded ? (
          <div>Loading user settings...</div>
        ) : (
          <div className={styles.popupBody}>
            <form
              onSubmit={isEdit ? (e) => e.preventDefault() : handleSubmit}
              autoComplete="off"
            >
              <label>
                Title:
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className={styles.modes} role="group" aria-label="Scheduling method">
                {[["Set a time", false], ["Find a time", true]].map(([label, find]) => (
                  <button key={label} type="button" aria-pressed={finding === find} onClick={() => changeScheduleMode(find)}>{label}</button>
                ))}
              </div>
{!finding && <>
              <label>
                All Day:
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                />
              </label>
              <label>
                Start Date:
                <CalendarDateInput value={toInputDateString(startDate)} onChange={setStartDate}
                />
              </label>
              <label>
                End Date:
                <CalendarDateInput value={toInputDateString(endDate)} onChange={setEndDate}
                />
              </label>
              </>}
              <div className={styles.timeFields}>
              {!finding && !allDay && (
                <>
                  <label>
                    Start Time:
                    <input
                      type="time"
                      step="60"
                      value={startTime}
                      placeholder="--:--"
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </label>
                  <label>
                    End Time:
                    <input
                      type="time"
                      step="60"
                      value={endTime}
                      placeholder="--:--"
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </label>
                </>
              )}
              {allDay ? (
                <>
                  <div>Duration: {dayCount > 0 ? dayCount + (dayCount === 1 ? " day" : " days") : "Choose dates"}</div>
                  <label><input type="checkbox" checked={blocksTime} onChange={(e) => setBlocksTime(e.target.checked)} /> Blocks time on calendar</label>
                </>
              ) : <label>
                Duration:
                <input
                  type="text"
                  value={durationDraft ?? duration}
                  placeholder="HH:MM"
                  onChange={(e) => setDurationDraft(e.target.value)}
                  onBlur={() => {
                    if (durationDraft === null || !/^\d{1,3}:[0-5]\d$/.test(durationDraft)) return;
                    setDuration(fromMinutes(toTime(durationDraft)));
                    if (startTime) setEndTime("");
                    setDurationDraft(null);
                  }}
                />
              </label>}

</div>
              {finding && <div className={styles.timeFields}>
              <label>
                Due Date:
                <CalendarDateInput value={toInputDateString(dueDate)} onChange={setDueDate}
                />
              </label>
              <label>
                Due Time:
                <input
                  type="time"
                  step="60"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                />
              </label>
</div>}
              <div className={styles.locationRow}>
                <div>Location
                  <AddressInput favorites={userLocations} onFavorite={id => {
                    setUseFavorite(true); setLocationId(String(id));
                  }} value={useFavorite ? userLocations.find(l => String(l.location_id) === locationId)?.location_name || "" : customAddress}
                    onChange={value => { setUseFavorite(false); setCustomAddress(value); }}
                    onSelectCoords={setCustomCoords} placeholder="Anywhere · choose or search" />
                </div>
                {(locationId || customAddress) && !allDay && (<label>
                Arrive early (HH:MM):
                <input
                  type="time"
                  step="60"
                  value={bufferTime}
                  onChange={(e) => setBufferTime(e.target.value)}
                />
              </label>)}
              </div>
              {!finding && !allDay && settingsLoaded && (locationId || customAddress) && startDate && startTime && (
                <TravelPreview tasks={tasks} taskId={task?.task_id} locations={userLocations} settings={userSettings}
                  startDate={startDate} startTime={startTime} buffer={bufferTime} locationId={locationId}
                  address={customAddress} coords={customCoords} />
              )}
              <div className={styles.extras}>
                <details><summary>Categories{selectedCategories.length ? " (" + selectedCategories.length + ")" : ""}</summary>              <label>
                Categories:
                <select
                  multiple
                  value={selectedCategories}
                  onChange={(e) =>
                    setSelectedCategories(
                      Array.from(e.target.selectedOptions, (opt) => opt.value)
                    )
                  }
                >
                  {userCategories.length === 0 ? (
                    <option disabled>No categories available</option>
                  ) : (
                    userCategories.map((cat) => (
                      <option key={cat.category_id} value={cat.category_id}>
                        {cat.name}
                      </option>
                    ))
                  )}
                </select>
              </label>

</details>
                {!finding && <details><summary>Repeat{taskRepeat !== "none" ? " · " + taskRepeat : ""}</summary>              {/* Repeat applies only to assigned tasks (has dates); BE handles series creation */}
              <label>
                Repeat:
                <select
                  id="taskRepeat"
                  value={taskRepeat}
                  onChange={(e) => setTaskRepeat(e.target.value)}
                  className={styles.input}
                >
                  <option value="none">Do not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>

              {taskRepeat !== "none" && (
                <label>
                  Repeat Until:
                  <CalendarDateInput value={toInputDateString(repeatUntil)} onChange={setRepeatUntil}
                  />
                </label>
              )}

</details>}
                <details><summary>Note{note ? " · added" : ""}</summary>              <label>
                Note:
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={160}
                />
              </label>

</details>
              </div>
              {/* Suggestions appear only for waiting tasks with known duration/due */}
              {finding && (
                <TaskSuggestionsPanel
                  excludeTaskId={task?.task_id}
                  userEmail={userEmail}
                  duration={toHHMMSS(duration)}
                  dueDate={toInputDateString(dueDate)}
                  dueTime={dueTime ? toHHMMSS(dueTime) : null}
                  bufferTime={toHHMMSS(bufferTime)}
                  locationId={useFavorite ? locationId : null}
                  customAddress={!useFavorite ? customAddress : null}
                  customCoords={!useFavorite ? customCoords : null}
                  onSelectSuggestion={(sug) => {
                    setFinding(false); setDueDate(""); setDueTime(""); setError("");
                    setStartDate(sug.startDate);
                    setEndDate(sug.endDate);
                    setStartTime(sug.startTime || "");
                    setEndTime(sug.endTime || "");
                  }}
                />
              )}

              {error && <p role="alert" className={styles.error}>{error}</p>}

              <div className={styles.buttons}>
                <button type="button" onClick={onClose}>
                  Cancel
                </button>

                {!isEdit && <button type="submit">{finding ? "Add to waiting list" : "Create task"}</button>}

                {isEdit && (
                  <>
                    <button
                      type="button"
                      className={styles.deleteButton}
                      onClick={handleDelete}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className={styles.updateButton}
                      onClick={handleUpdate}
                    >
                      Save changes
                    </button>

                  </>
                )}
              </div>
            </form>
          </div>
        )}
        {statusMessage && (
          <div
            role="status" className={`${styles.statusBox} ${
              statusType === "success" ? styles.success : styles.error
            }`}
          >
            {statusMessage}
          </div>
        )}
      </div>

      {/* Confirm simple actions (non-series) */}
      {confirmAction && (
        <ConfirmModal
          message={confirmMessage} confirmLabel={confirmLabel}
          onConfirm={confirmAction}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {/* Scope selector for repeating series edits/deletes */}
      <RepeatActionPopup
        open={showRepeatPopup}
        onClose={() => setShowRepeatPopup(false)}
        onSelect={handleRepeatPopupSelect}
        actionType={repeatPopupAction}
        taskTitle={title}
      />
    </div>
    </ModalFrame>
  );
}
