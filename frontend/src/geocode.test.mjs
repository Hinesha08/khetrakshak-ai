import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  GEOCODING_ENDPOINT,
  GeocodeError,
  buildGeocodeUrl,
  buildPlaceSelection,
  loadLastChosenPlace,
  resetMemoryPlace,
  saveLastChosenPlace,
  searchPlaces,
} from "./geocode.js";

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

test("place search and error labels exist in en, hi, and mr", () => {
  const keys = [
    "setup_place_search_label",
    "setup_place_search_placeholder",
    "setup_place_searching",
    "setup_place_pick_prompt",
    "setup_place_no_results",
    "setup_place_error",
    "setup_place_timeout",
    "setup_place_selected",
    "setup_place_recent",
  ];
  for (const key of keys) {
    assert.ok(i18nEn[key]?.trim(), `en.json missing ${key}`);
    assert.ok(i18nHi[key]?.trim(), `hi.json missing ${key}`);
    assert.ok(i18nMr[key]?.trim(), `mr.json missing ${key}`);
  }
  assert.equal(i18nEn.setup_place_search_label, "Type your village, town or area");
  assert.equal(
    i18nEn.setup_place_error,
    "Could not search places. Check your internet or pick a city below."
  );
});

test("buildGeocodeUrl sends documented Open-Meteo geocoding parameters for India", () => {
  const raw = buildGeocodeUrl("Baramati", "mr");
  const u = new URL(raw);
  assert.equal(`${u.origin}${u.pathname}`, GEOCODING_ENDPOINT);
  assert.equal(u.searchParams.get("name"), "Baramati");
  assert.equal(u.searchParams.get("count"), "8");
  assert.equal(u.searchParams.get("language"), "mr");
  assert.equal(u.searchParams.get("countryCode"), "IN");
  assert.equal(u.searchParams.get("format"), "json");
});

test("searchPlaces parses results with district/admin area and state without auto-selecting", async () => {
  let calledUrl = "";
  const fakeFetch = async (url) => {
    calledUrl = url;
    return {
      ok: true,
      json: async () => ({
        results: [
          {
            id: 1277091,
            name: "Bārāmati",
            latitude: 18.15174,
            longitude: 74.57767,
            country_code: "IN",
            admin1: "Maharashtra",
            admin2: "Pune",
            admin3: "Baramati",
          },
          {
            id: 9999,
            name: "Bārāmati Camp",
            latitude: 18.16,
            longitude: 74.58,
            country_code: "IN",
            admin1: "Maharashtra",
            admin3: "Baramati Taluka",
          },
        ],
      }),
    };
  };

  const results = await searchPlaces({
    query: "Baramati",
    language: "hi",
    mode: "live",
    fetchFn: fakeFetch,
  });

  assert.match(calledUrl, /language=hi/);
  assert.equal(results.length, 2);
  assert.equal(results[0].name, "Bārāmati");
  assert.equal(results[0].districtOrAdmin, "Pune");
  assert.equal(results[0].state, "Maharashtra");
  assert.equal(results[1].districtOrAdmin, "Baramati Taluka");

  // Choosing a place produces the exact same selection shape used by presets / GPS.
  const prevSelection = { cropId: "wheat", stageId: "flowering", districtId: "pune" };
  const nextSelection = buildPlaceSelection(results[0], prevSelection);
  assert.equal(nextSelection.districtId, "");
  assert.equal(nextSelection.latitude, 18.1517);
  assert.equal(nextSelection.longitude, 74.5777);
  assert.equal(nextSelection.locationLabel, "Bārāmati, Maharashtra");
  assert.equal(nextSelection.cropId, "wheat");
  assert.equal(nextSelection.stageId, "flowering");
  assert.equal("status" in nextSelection, false);
  assert.equal("color" in nextSelection, false);

  // Confirm CropSetup does not auto-select results or add a separate forecast call path.
  const setupSrc = fs.readFileSync(
    path.join(HERE, "pages", "CropSetup.jsx"),
    "utf8"
  );
  assert.doesNotMatch(setupSrc, /handlePickSearchedPlace\(items\[0\]\)/);
  assert.match(setupSrc, /onClick=\{\(\) => handlePickSearchedPlace\(place\)\}/);
});

test("empty results, network error, and 10s timeout return safely without producing a color", async () => {
  const emptyResults = await searchPlaces({
    query: "Baramati",
    mode: "live",
    fetchFn: async () => ({ ok: true, json: async () => ({ generationtime_ms: 0.1 }) }),
  });
  assert.deepEqual(emptyResults, []);

  await assert.rejects(
    () =>
      searchPlaces({
        query: "Baramati",
        mode: "live",
        fetchFn: async () => {
          throw new TypeError("offline");
        },
      }),
    (err) => err instanceof GeocodeError && err.code === "network"
  );

  await assert.rejects(
    () =>
      searchPlaces({
        query: "Baramati",
        mode: "live",
        timeoutMs: 20,
        fetchFn: (_url, { signal }) =>
          new Promise((_, reject) => {
            signal.addEventListener("abort", () => {
              const e = new Error("Aborted");
              e.name = "AbortError";
              reject(e);
            });
          }),
      }),
    (err) => err instanceof GeocodeError && err.code === "timeout"
  );
});

test("Demo mode makes zero geocoding API calls and memory fallback stores last place safely", async () => {
  let fetchCalled = false;
  const results = await searchPlaces({
    query: "Pune",
    mode: "demo",
    fetchFn: async () => {
      fetchCalled = true;
      return { ok: true, json: async () => ({ results: [] }) };
    },
  });
  assert.equal(fetchCalled, false);
  assert.deepEqual(results, []);

  resetMemoryPlace();
  const saved = saveLastChosenPlace({
    id: 1,
    name: "Niphad",
    admin2: "Nashik",
    admin1: "Maharashtra",
    latitude: 20.07,
    longitude: 74.11,
  });
  assert.equal(saved.name, "Niphad");
  assert.equal(loadLastChosenPlace().state, "Maharashtra");
});
