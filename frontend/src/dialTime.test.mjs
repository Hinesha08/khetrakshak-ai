import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  formatHourRangeReadout,
  getColdestReadingIndex,
  getSelectedHourTag,
  isForecastCurrentHour,
} from "./dialTime.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const i18nEn = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "en.json"), "utf8")
);
const i18nHi = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "hi.json"), "utf8")
);
const i18nMr = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "mr.json"), "utf8")
);

test("Night Dial readout labels exist in en, hi, and mr", () => {
  const keys = [
    "dial_time_to",
    "dial_tag_now",
    "dial_tag_coldest",
    "dial_forecast_caption",
  ];
  for (const key of keys) {
    assert.ok(i18nEn[key]?.trim(), `en.json missing ${key}`);
    assert.ok(i18nHi[key]?.trim(), `hi.json missing ${key}`);
    assert.ok(i18nMr[key]?.trim(), `mr.json missing ${key}`);
  }
  assert.equal(i18nEn.dial_tag_now, "Now");
  assert.equal(i18nEn.dial_tag_coldest, "Coldest hour");
  assert.equal(i18nEn.dial_forecast_caption, "Forecast for this hour");
});

test("formatHourRangeReadout formats 24h and 12h AM/PM ranges in the forecast timezone", () => {
  const sixAm = formatHourRangeReadout("2026-12-19T06:00:00+05:30", i18nEn);
  assert.equal(sixAm.range24, "06:00 to 07:00");
  assert.equal(sixAm.range12, "6 AM to 7 AM");

  const elevenPm = formatHourRangeReadout("2026-12-19T23:00:00+05:30", i18nEn);
  assert.equal(elevenPm.range24, "23:00 to 00:00");
  assert.equal(elevenPm.range12, "11 PM to 12 AM");

  const noonHi = formatHourRangeReadout("2026-12-19T12:00:00+05:30", i18nHi);
  assert.equal(noonHi.range24, "12:00 से 13:00");
  assert.equal(noonHi.range12, "12 PM से 1 PM");

  const midnightMr = formatHourRangeReadout("2026-12-19T00:00:00+05:30", i18nMr);
  assert.equal(midnightMr.range24, "00:00 ते 01:00");
  assert.equal(midnightMr.range12, "12 AM ते 1 AM");
});

test("'Now' and 'Coldest hour' tags appear only when accurate in the forecast timezone", () => {
  const readings = [
    { time: "2026-12-19T18:00:00+05:30", temp_c: 9.0 },
    { time: "2026-12-19T19:00:00+05:30", temp_c: 7.2 },
    { time: "2026-12-20T04:00:00+05:30", temp_c: -1.4 },
    { time: "2026-12-20T05:00:00+05:30", temp_c: 1.5 },
  ];

  // Current instant is 19:59 IST (+05:30): inside 19:00..20:00 IST regardless of device TZ.
  const now1959Ist = Date.parse("2026-12-19T19:59:00+05:30");
  assert.equal(isForecastCurrentHour(readings[1].time, now1959Ist), true);
  assert.equal(isForecastCurrentHour(readings[2].time, now1959Ist), false);

  // Selected hour 1 (19:00) gets "now"; hour 2 (04:00) gets "coldest"; hour 3 gets null.
  assert.equal(getColdestReadingIndex(readings), 2);
  assert.equal(getSelectedHourTag(readings, 1, now1959Ist), "now");
  assert.equal(getSelectedHourTag(readings, 2, now1959Ist), "coldest");
  assert.equal(getSelectedHourTag(readings, 3, now1959Ist), null);

  // If the current hour is ALSO the coldest hour, "Now" takes precedence instead of "Coldest hour".
  const now0415Ist = Date.parse("2026-12-20T04:15:00+05:30");
  assert.equal(getSelectedHourTag(readings, 2, now0415Ist), "now");
});

test("NightDial labels are display-only and never compute or alter risk color", () => {
  const dialSrc = fs.readFileSync(
    path.join(HERE, "components", "NightDial.jsx"),
    "utf8"
  );
  assert.match(dialSrc, /t\.dial_forecast_caption/);
  assert.match(dialSrc, /status = "green"/);
  assert.doesNotMatch(dialSrc, /setStatus/);
  assert.doesNotMatch(dialSrc, /assess_frost_risk/);
});
