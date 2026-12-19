/**
 * Timezone-safe formatting helpers for the Night Dial hourly readout.
 * Reads the hour directly from the forecast ISO timestamp (its own place timezone,
 * such as +05:30 for India) instead of shifting to the browser/device timezone.
 * Display-only: never touches risk color, danger hours, or thresholds.
 */

const ONE_HOUR_MS = 60 * 60 * 1000;

export function parseForecastHourParts(isoString) {
  if (!isoString) return null;
  const match = String(isoString).match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  return { hour, minute };
}

function pad2(num) {
  return String(num).padStart(2, "0");
}

function format12HourPart(hour24) {
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12} ${suffix}`;
}

export function formatHourRangeReadout(isoString, t = {}) {
  const parts = parseForecastHourParts(isoString);
  if (!parts) {
    return { range24: "--:--", range12: "" };
  }

  const startHour = parts.hour;
  const endHour = (startHour + 1) % 24;
  const joinWord = t.dial_time_to || "to";

  const range24 = `${pad2(startHour)}:00 ${joinWord} ${pad2(endHour)}:00`;
  const range12 = `${format12HourPart(startHour)} ${joinWord} ${format12HourPart(endHour)}`;

  return { range24, range12 };
}

export function isForecastCurrentHour(isoString, nowMs = Date.now()) {
  if (!isoString || !Number.isFinite(nowMs)) return false;
  const raw = String(isoString).trim();
  // Require explicit timezone offset (Z or +/-HH:MM) so device timezone cannot shift it.
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) return false;
  const startMs = Date.parse(raw);
  if (!Number.isFinite(startMs)) return false;
  return nowMs >= startMs && nowMs < startMs + ONE_HOUR_MS;
}

export function getColdestReadingIndex(readings = []) {
  if (!Array.isArray(readings) || readings.length === 0) return -1;
  let minIdx = 0;
  for (let i = 1; i < readings.length; i += 1) {
    if (readings[i].temp_c < readings[minIdx].temp_c) {
      minIdx = i;
    }
  }
  return minIdx;
}

export function getSelectedHourTag(readings = [], selectedIdx = 0, nowMs = Date.now()) {
  if (!Array.isArray(readings) || readings.length === 0) return null;
  const selected = readings[selectedIdx] || readings[0];
  if (!selected) return null;

  if (isForecastCurrentHour(selected.time, nowMs)) {
    return "now";
  }

  const coldestIdx = getColdestReadingIndex(readings);
  if (coldestIdx >= 0 && selected.temp_c === readings[coldestIdx].temp_c) {
    return "coldest";
  }

  return null;
}
