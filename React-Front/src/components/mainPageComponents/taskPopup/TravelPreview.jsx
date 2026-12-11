import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { calendarWithTravel, useTravel } from "../travel";
import styles from "./taskPopup.module.css";

export default function TravelPreview({ tasks, taskId, locations, settings, startDate, startTime, buffer, locationId, address, coords }) {
  const draft = useMemo(() => {
    const start = new Date(startDate + "T" + startTime);
    return { id: "preview", title: "", start, end: start, location_id: locationId || null,
      task_buffertime: buffer, custom_location_address: address,
      custom_location_latitude: coords.lat, custom_location_longitude: coords.lng };
  }, [startDate, startTime, buffer, locationId, address, coords]);
  const [ready, setReady] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setReady(draft), 450);
    return () => clearTimeout(timer);
  }, [draft]);
  const routeTasks = useMemo(() => ready === draft && Number.isFinite(+draft.start)
    ? [...tasks.filter(task => String(task.id) !== String(taskId)), draft] : [], [ready, draft, tasks, taskId]);
  const { trips } = useTravel(routeTasks, locations, settings, draft.id);
  let text = "Checking travel time…";
  if (ready === draft && trips) {
    const segment = calendarWithTravel([draft], trips).find(event => event.travelTo);
    if (segment) {
      text = "Leave at " + format(segment.start, "HH:mm") + " · Arrive at " + format(segment.end, "HH:mm") + " · " + segment.travelLabel;
      if (trips[0].previous?.end > segment.start) text += " · Overlaps the previous task";
    } else {
      text = trips.length && !Number.isFinite(trips[0].duration_seconds)
        ? "Travel time unavailable" : "No travel needed";
    }
  }
  return <p className={styles.travelPreview} role="status">{text}</p>;
}
