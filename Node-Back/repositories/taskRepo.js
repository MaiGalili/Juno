// repositories/taskRepo.js
const db = require("../db");

// task_all_day uses the existing numeric column: 0 timed, 1 all-day/free, 2 all-day/busy.
function allDayMode(allDay, blocksTime) {
  if (!allDay) return 0;
  return blocksTime ? 2 : 1;
}

// Fetch any assigned task overlapping the search window.
// Sorted by start date/time. Includes location fields for travel calculations.
async function getAssignedBetween(email, startDate, endDate) {
  const [rows] = await db.promise().query(
    `
    SELECT
      t.task_id, t.task_all_day, t.task_buffertime,
      a.task_start_date, a.task_end_date,
      a.task_start_time, a.task_end_time,
      -- for travel:
      t.location_id,
      t.custom_location_address, t.custom_location_latitude, t.custom_location_longitude,
      loc.latitude  AS location_latitude,
      loc.longitude AS location_longitude
    FROM assigned a
    JOIN task t     ON t.task_id = a.task_id
    LEFT JOIN location loc ON loc.location_id = t.location_id
    WHERE t.email = ?
      AND a.task_end_date >= ?
      AND a.task_start_date <= ?
    ORDER BY a.task_start_date, a.task_start_time
    `,
    [email, startDate, endDate]
  );
  return rows;
}

// Fetch a waiting-list task (base task + waiting fields) by task_id and owner. Also aggregates category IDs into a numeric array (category_ids).
async function getWaitingById(waitingId, email) {
  const [rows] = await db.promise().query(
    `SELECT t.*,
      w.task_duedate, w.task_duetime,
      GROUP_CONCAT(tc.category_id) AS category_ids_csv
    FROM task t
    JOIN waiting_list w ON w.task_id = t.task_id
    LEFT JOIN task_category tc ON tc.task_id = t.task_id
    WHERE t.task_id = ? AND t.email = ?
    GROUP BY t.task_id`,
    [waitingId, email]
  );
  const row = rows[0];
  if (!row) return null;
  // Parse comma-separated categories into number[]
  row.category_ids = row.category_ids_csv
    ? row.category_ids_csv.split(",").map((x) => Number(x))
    : [];
  return row;
}

// Insert a brand-new assigned task (base task + assigned row) inside an existing transaction. Does NOT commit.
async function createAssignedTaskTx(conn, payload) {
  const [insTask] = await conn.query(
    `INSERT INTO task
      (task_title, task_duration, task_note, task_buffertime, location_id,
       custom_location_address, custom_location_latitude, custom_location_longitude,
       task_all_day, task_repeat, repeat_until, email, series_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', NULL, ?, NULL)`,
    [
      payload.title,
      payload.duration,
      payload.note,
      payload.buffer_time,
      payload.location_id,
      payload.custom_location_address,
      payload.custom_location_latitude,
      payload.custom_location_longitude,
      payload.allDayMode || 0,
      payload.user_email,
    ]
  );
  const newTaskId = insTask.insertId;

  await conn.query(
    `INSERT INTO assigned
       (task_id, task_start_date, task_end_date, task_start_time, task_end_time)
     VALUES (?, ?, ?, ?, ?)`,
    [
      newTaskId,
      payload.start_date,
      payload.end_date,
      payload.start_time,
      payload.end_time,
    ]
  );

  // Insert categories if provided
  if (Array.isArray(payload.category_ids)) {
    for (const cid of payload.category_ids) {
      await conn.query(
        `INSERT INTO task_category (task_id, category_id) VALUES (?, ?)`,
        [newTaskId, cid]
      );
    }
  }

  return { task_id: newTaskId };
}

// Promote a waiting task to an assigned task within a single DB transaction.
async function promoteWaitingToAssigned(waitingId, payload) {
  const conn = db.promise();
  try {
    await conn.beginTransaction();

    const created = await createAssignedTaskTx(conn, payload);

    // Delete the old waiting task by removing the row from `task`.
    await conn.query(`DELETE FROM task WHERE task_id = ? AND email = ?`, [
      waitingId,
      payload.user_email,
    ]);

    await conn.commit();
    return created;
  } catch (e) {
    await conn.rollback();
    throw e;
  }
}

// Get a single assigned task by its id+owner, including assigned timings and categories IDs.
async function getAssignedById(assignedId, email) {
  const [rows] = await db.promise().query(
    `SELECT t.*,
            a.task_start_date, a.task_end_date, a.task_start_time, a.task_end_time,
            GROUP_CONCAT(tc.category_id) AS category_ids_csv
     FROM task t
     JOIN assigned a ON a.task_id = t.task_id
     LEFT JOIN task_category tc ON tc.task_id = t.task_id
     WHERE t.task_id = ? AND t.email = ?
     GROUP BY t.task_id`,
    [assignedId, email]
  );
  const row = rows[0];
  if (!row) return null;
  // Parse comma-separated categories into number[]
  row.category_ids = row.category_ids_csv
    ? row.category_ids_csv.split(",").map((x) => Number(x))
    : [];
  return row;
}

// Insert a brand-new waiting task (base task + waiting_list row) inside an existing transaction. Does not commit
async function createWaitingTaskTx(conn, payload) {
  // Insert a new base task row (no assigned rows for waiting tasks)
  const [insTask] = await conn.query(
    `INSERT INTO task
       (task_title, task_duration, task_note, task_buffertime, location_id,
        custom_location_address, custom_location_latitude, custom_location_longitude,
        email)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.title,
      payload.duration,
      payload.note,
      payload.buffer_time,
      payload.location_id,
      payload.custom_location_address,
      payload.custom_location_latitude,
      payload.custom_location_longitude,
      payload.user_email,
    ]
  );
  const newTaskId = insTask.insertId;

  // Insert the waiting_list row (due date/time)
  await conn.query(
    `INSERT INTO waiting_list (task_id, task_duedate, task_duetime)
     VALUES (?, ?, ?)`,
    [newTaskId, payload.due_date, payload.due_time]
  );

  // Copy categories if provided
  if (Array.isArray(payload.category_ids)) {
    for (const cid of payload.category_ids) {
      await conn.query(
        `INSERT INTO task_category (task_id, category_id) VALUES (?, ?)`,
        [newTaskId, cid]
      );
    }
  }

  return { task_id: newTaskId };
}

// Demote an assigned task to a waiting task in a single transaction
async function demoteAssignedToWaiting(assignedId, payload) {
  const conn = db.promise();
  try {
    await conn.beginTransaction();

    // Create the new waiting task
    const created = await createWaitingTaskTx(conn, payload);

    // Delete the original (assigned) task row; child 'assigned' row is removed via FK CASCADE
    await conn.query(`DELETE FROM task WHERE task_id = ? AND email = ?`, [
      assignedId,
      payload.user_email,
    ]);

    await conn.commit();
    return created;
  } catch (e) {
    await conn.rollback();
    throw e;
  }
}

module.exports = {
  allDayMode,
  getAssignedBetween,
  getWaitingById,
  promoteWaitingToAssigned,
  getAssignedById,
  demoteAssignedToWaiting,
};
