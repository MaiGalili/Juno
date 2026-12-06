import { buildTravelLegs, calendarWithTravel } from "./travel";

const at = (time, day = "2026-12-01") => new Date(day + "T" + time);
const locations = new Map([
  ["1", { location_name: "Home", latitude: 32, longitude: 35 }],
  ["2", { location_name: "Office", latitude: 32.1, longitude: 35.1 }],
  ["3", { location_name: "School", latitude: 32.2, longitude: 35.2 }],
]);

function event(id, time, end, location_id, day) {
  return { id, title: id, start: at(time, day), end: at(end, day), location_id,
    raw: { task_buffertime: "00:10:00" } };
}

test("arrives before the buffer and displays departure before arrival", () => {
  const tasks = [event("Meeting", "09:00", "10:00", 2)];
  const [leg] = buildTravelLegs(tasks, locations, 1);
  expect(leg.arrival).toEqual(at("08:50"));
  const trip = calendarWithTravel(tasks, [{ ...leg, duration_seconds: 1200, status: "OK" }])[1];
  expect(trip.start).toEqual(at("08:30"));
  expect(trip.end).toEqual(at("08:50"));
});

test("a phone call preserves the last physical location, and each day starts at home", () => {
  const tasks = [
    event("Office", "09:00", "10:00", 2), event("Call", "10:00", "10:20", null),
    event("School", "11:00", "12:00", 3), event("Tomorrow", "09:00", "10:00", 3, "2026-12-02"),
  ];
  const legs = buildTravelLegs(tasks, locations, 1);
  expect(legs.map(leg => leg.target.id)).toEqual(["Office", "School", "Tomorrow"]);
  expect(legs.map(leg => leg.from.lat)).toEqual([32, 32.1, 32]);
});

test("an unknown route is disclosed on the task", () => {
  const tasks = [event("Meeting", "09:00", "10:00", 2)];
  const [leg] = buildTravelLegs(tasks, locations, 1);
  const events = calendarWithTravel(tasks, [{ ...leg, duration_seconds: null }]);
  expect(events).toHaveLength(1);
  expect(events[0].title).toMatch(/travel time unknown/i);
});

test("editing a favorite address replaces coordinates from an older calendar response", () => {
  const task = event("Meeting", "09:00", "10:00", 2);
  task.raw.location_latitude = 32.1;
  task.raw.location_longitude = 35.1;
  const edited = new Map(locations);
  edited.set("2", { location_name: "New office", latitude: 32.5, longitude: 35.5 });
  const [trip] = buildTravelLegs([task], edited, 1);
  expect(trip.to).toEqual({ lat: 32.5, lng: 35.5 });
  expect(trip.arrival).toEqual(at("08:50"));
});
