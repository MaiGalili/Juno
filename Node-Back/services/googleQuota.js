const db = require("../db");

const dailyTravelLimit = 100;

let tableReady;
async function reserveTravelRequests(units = 1) {
  if (!Number.isInteger(units) || units < 1 || units > dailyTravelLimit) return false;
  const sql = db.promise();
  const day = new Date().toISOString().slice(0, 10);
  // Bootstrap existing installations without resetting usage on restart.
  if (!tableReady) {
    tableReady = sql.query(`CREATE TABLE IF NOT EXISTS google_daily_usage (
      usage_day DATE NOT NULL,
      service VARCHAR(24) NOT NULL,
      used INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (usage_day, service)
    ) ENGINE=InnoDB`).catch(error => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
  await sql.query(
    "INSERT INTO google_daily_usage (usage_day, service) VALUES (?, ?) ON DUPLICATE KEY UPDATE used = used",
    [day, "travel"]
  );
  // The conditional increment is atomic across requests and server processes.
  const [result] = await sql.query(
    "UPDATE google_daily_usage SET used = used + ? WHERE usage_day = ? AND service = ? AND used <= ?",
    [units, day, "travel", dailyTravelLimit - units]
  );
  return result.affectedRows === 1;
}

module.exports = { reserveTravelRequests };
