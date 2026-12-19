import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { filterCropsForSetup, isCropSelectable } from "./cropSearch.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");

const thresholds = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "data", "crop_thresholds.json"), "utf8")
);
const i18nEn = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "en.json"), "utf8")
);
const i18nHi = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "hi.json"), "utf8")
);
const i18nMr = JSON.parse(
  fs.readFileSync(path.join(HERE, "i18n", "mr.json"), "utf8")
);
const TRANSLATIONS = { en: i18nEn, hi: i18nHi, mr: i18nMr };

test("all new crop search and collapse labels exist in en, hi, and mr", () => {
  const requiredKeys = [
    "setup_crop_search_label",
    "setup_crop_search_placeholder",
    "setup_crop_search_clear",
    "setup_crop_not_found",
    "setup_coming_soon_group",
    "setup_coming_locked_msg",
    "setup_coming_show_all",
    "setup_coming_hide",
    "setup_coming_soon_note",
  ];
  for (const key of requiredKeys) {
    assert.ok(i18nEn[key]?.trim(), `en.json missing ${key}`);
    assert.ok(i18nHi[key]?.trim(), `hi.json missing ${key}`);
    assert.ok(i18nMr[key]?.trim(), `mr.json missing ${key}`);
  }
  assert.equal(i18nEn.setup_coming_soon_group, "More crops coming soon");
  assert.equal(
    i18nEn.setup_coming_locked_msg,
    "Coming soon. Data is not checked yet."
  );
  assert.equal(
    i18nEn.setup_crop_not_found,
    "This crop is not available yet. The app never guesses."
  );
});

test("crop search finds active crops across English, Hindi, and Marathi names", () => {
  const queries = [
    { q: "wheat", expectedId: "wheat" },
    { q: "गेहूं", expectedId: "wheat" },
    { q: "गहू", expectedId: "wheat" },
    { q: "apple", expectedId: "apple" },
    { q: "सेब", expectedId: "apple" },
    { q: "सफरचंद", expectedId: "apple" },
    { q: "potato", expectedId: "potato" },
    { q: "आलू", expectedId: "potato" },
    { q: "बटाटा", expectedId: "potato" },
    { q: "sugarcane", expectedId: "sugarcane" },
    { q: "गन्ना", expectedId: "sugarcane" },
    { q: "ऊस", expectedId: "sugarcane" },
    { q: "संतरा", expectedId: "citrus" },
    { q: "लिंबू", expectedId: "citrus" },
  ];

  for (const { q, expectedId } of queries) {
    const res = filterCropsForSetup(thresholds, q, TRANSLATIONS);
    assert.equal(res.noMatch, false, `Expected match for '${q}'`);
    assert.ok(
      res.activeCrops.some((c) => c.id === expectedId),
      `Expected active crop '${expectedId}' for query '${q}'`
    );
  }
});

test("locked crops stay unselectable and never trigger the engine", () => {
  const mangoRes = filterCropsForSetup(thresholds, "आम", TRANSLATIONS);
  assert.equal(mangoRes.activeCrops.length, 0);
  assert.deepEqual(
    mangoRes.lockedCrops.map((c) => c.id),
    ["mango"]
  );
  assert.equal(isCropSelectable(mangoRes.lockedCrops[0]), false);

  const tomatoRes = filterCropsForSetup(thresholds, "tomato", TRANSLATIONS);
  assert.equal(tomatoRes.activeCrops.length, 0);
  assert.deepEqual(
    tomatoRes.lockedCrops.map((c) => c.id),
    ["tomato"]
  );
  assert.equal(isCropSelectable(tomatoRes.lockedCrops[0]), false);

  // Confirm CropSetup renders locked crops as disabled buttons without an onClick handler.
  const setupSrc = fs.readFileSync(
    path.join(HERE, "pages", "CropSetup.jsx"),
    "utf8"
  );
  assert.match(setupSrc, /className="locked-chip"\s+disabled/);
  assert.match(setupSrc, /const \[showLockedCrops, setShowLockedCrops\] = useState\(false\)/);
});

test("unknown crop query shows not-available message and never guesses or calls engine", () => {
  for (const unknown of ["dragonfruit", "अंगूर", "द्राक्षे"]) {
    const res = filterCropsForSetup(thresholds, unknown, TRANSLATIONS);
    assert.equal(res.hasQuery, true);
    assert.equal(res.activeCrops.length, 0);
    assert.equal(res.lockedCrops.length, 0);
    assert.equal(res.noMatch, true);
    assert.equal("status" in res, false);
    assert.equal("color" in res, false);
  }

  // Clearing the query restores the normal active + locked crop lists.
  const restored = filterCropsForSetup(thresholds, "", TRANSLATIONS);
  assert.equal(restored.hasQuery, false);
  assert.equal(restored.noMatch, false);
  assert.equal(restored.activeCrops.length, 5);
  assert.equal(restored.lockedCrops.length, 9);
});

test("search and collapsed toggle never change thresholds or risk colors", () => {
  const before = JSON.stringify(thresholds);
  const full = filterCropsForSetup(thresholds, "", TRANSLATIONS);
  const filtered = filterCropsForSetup(thresholds, "wheat", TRANSLATIONS);
  assert.equal(JSON.stringify(thresholds), before);
  assert.equal("status" in filtered, false);
  assert.equal(filtered.activeCrops[0].stages.length, full.activeCrops[0].stages.length);
});
