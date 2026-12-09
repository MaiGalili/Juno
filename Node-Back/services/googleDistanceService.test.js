const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

test("past drives use road duration and concurrent lookups share one reservation", async () => {
  const urls = [];
  let granted = true;
  const context = {
    module: { exports: {} }, URLSearchParams,
    process: { env: { GOOGLE_TRAVEL_LIVE: "true", GOOGLE_MAPS_API_KEY: "test" } },
    require(name) {
      if (name === "./googleQuota") return { reserveTravelRequests: async () => granted };
      assert.equal(name, "node-fetch");
      return async url => {
        urls.push(new URL(url));
        const element = { status: "OK", distance: { value: 4549 }, duration: { value: 568 } };
        return { ok: true, json: async () => ({ status: "OK", rows: [{ elements: [element] }] }) };
      };
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "googleDistanceService.js"), "utf8"), context);
  const { travelLeg } = context.module.exports;
  const home = { lat: 32.8, lng: 35 }, work = { lat: 32.78, lng: 35 };
  const run = (mode, time) => travelLeg(home, work, mode, undefined, time);
  const past = Date.now() / 1000 - 86400, future = Math.floor(past + 172800);
  const [trip] = await Promise.all([run("driving", past), run("driving", past)]);
  assert.equal(urls.length, 1);
  assert.equal(urls[0].searchParams.has("departure_time"), false);
  assert.equal(trip.duration_seconds, 568);
  assert.equal(trip.source, "standard_route");
  await run("transit", future);
  assert.equal(urls[1].searchParams.get("arrival_time"), String(future));
  await run("driving", future);
  assert.ok(Number(urls[2].searchParams.get("departure_time")) < future);
  granted = false;
  assert.equal((await run("driving", future + 3600)).source, "previous_route");
  assert.equal((await travelLeg(work, home, "driving", undefined, future)).status, "UNKNOWN");
});
