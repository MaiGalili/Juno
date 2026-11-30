const router = require("express").Router();
const { travelLeg } = require("../services/googleDistanceService");

router.post("/matrix", async (req, res) => {
  if (!req.session?.userEmail) return res.status(401).json({ success: false, message: "Sign in to calculate travel" });
  const { legs, mode } = req.body || {};
  if (!Array.isArray(legs)) return res.status(400).json({ success: false, message: "Expected a list of travel legs" });
  const results = [];
  for (const leg of legs) {
    if (req.aborted || res.destroyed) return;
    const result = await travelLeg(leg?.from, leg?.to, mode, undefined, leg?.arrivalSec);
    results.push({ i: results.length, ...result });
  }
  const complete = results.every(r => r.status !== "UNKNOWN");
  res.json({
    success: true, complete, results,
    meters: complete ? results.reduce((sum, r) => sum + r.distance_meters, 0) : null,
    seconds: complete ? results.reduce((sum, r) => sum + r.duration_seconds, 0) : null,
  });
});

module.exports = router;
