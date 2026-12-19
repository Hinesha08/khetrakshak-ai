import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isCropSelectable } from "./cropSearch.js";
import {
  PATHSHALA_STORAGE_KEY,
  resetMemoryProgress,
} from "./pathshalaStore.js";
import {
  EMPTY_SELECTION,
  GUEST_PROFILE_ID,
  MAX_PROFILES,
  applySavedFieldToSelection,
  createProfile,
  deleteAllProfiles,
  deleteProfile,
  getFieldsForProfile,
  listProfiles,
  loadActiveProfileId,
  loadProgressForProfile,
  profileStorageKey,
  recordRecentField,
  resetMemoryProfiles,
  saveActiveProfileId,
  saveQuizProgressForProfile,
  toggleFavouriteField,
} from "./profileStore.js";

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

function makeMemoryLocalStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    _raw: store,
  };
}

function withFakeWindow(ls, fn) {
  const prev = globalThis.window;
  globalThis.window = ls ? { localStorage: ls } : {};
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
}

test("two profiles keep separate lesson progress, recent fields, and favourites under own keys", () => {
  const ls = makeMemoryLocalStorage();
  withFakeWindow(ls, () => {
    resetMemoryProgress();
    resetMemoryProfiles();

    const p1 = createProfile({ name: "Ramesh", language: "hi" }).profile;
    const p2 = createProfile({ name: "Sita", language: "mr" }).profile;

    saveQuizProgressForProfile(p1.id, "what_is_frost", 3, 3);
    saveQuizProgressForProfile(p2.id, "radiation_frost", 2, 3);

    recordRecentField(
      p1.id,
      {
        districtId: "shimla",
        latitude: 31.1,
        longitude: 77.17,
        locationLabel: "Shimla",
        cropId: "apple",
        stageId: "bloom",
      },
      thresholds
    );
    toggleFavouriteField(
      p2.id,
      {
        districtId: "pune",
        latitude: 18.52,
        longitude: 73.86,
        locationLabel: "Pune",
        cropId: "wheat",
        stageId: "flowering",
      },
      thresholds
    );

    assert.ok(ls.getItem(profileStorageKey(p1.id)));
    assert.ok(ls.getItem(profileStorageKey(p2.id)));

    const prog1 = loadProgressForProfile(p1.id);
    const prog2 = loadProgressForProfile(p2.id);
    assert.equal(prog1.bestScores.what_is_frost, 3);
    assert.equal(prog1.completed.radiation_frost, undefined);
    assert.equal(prog2.bestScores.radiation_frost, 2);
    assert.equal(prog2.completed.what_is_frost, undefined);

    assert.equal(getFieldsForProfile(p1.id).recentFields.length, 1);
    assert.equal(getFieldsForProfile(p1.id).favouriteFields.length, 0);
    assert.equal(getFieldsForProfile(p2.id).recentFields.length, 0);
    assert.equal(getFieldsForProfile(p2.id).favouriteFields.length, 1);
  });
});

test("existing Pathshala progress survives as guest progress and is isolated from profiles", () => {
  const existingGuest = JSON.stringify({
    completed: { what_is_frost: true },
    bestScores: { what_is_frost: 3 },
  });
  const ls = makeMemoryLocalStorage({ [PATHSHALA_STORAGE_KEY]: existingGuest });

  withFakeWindow(ls, () => {
    resetMemoryProfiles();
    assert.equal(loadActiveProfileId(), GUEST_PROFILE_ID);

    const guestProg = loadProgressForProfile(GUEST_PROFILE_ID);
    assert.equal(guestProg.completed.what_is_frost, true);
    assert.equal(guestProg.bestScores.what_is_frost, 3);

    const p1 = createProfile({ name: "Asha", language: "en" }).profile;
    assert.deepEqual(loadProgressForProfile(p1.id), {
      completed: {},
      bestScores: {},
    });
    saveQuizProgressForProfile(p1.id, "after_frost", 1, 3);
    // Guest progress stays untouched.
    assert.equal(loadProgressForProfile(GUEST_PROFILE_ID).bestScores.after_frost, undefined);
  });
});

test("deleting one profile leaves others intact, corrupt profile is ignored cleanly, and max 5 limit holds", () => {
  const ls = makeMemoryLocalStorage();
  withFakeWindow(ls, () => {
    resetMemoryProfiles();
    const created = [];
    for (let i = 0; i < MAX_PROFILES; i += 1) {
      const r = createProfile({ name: `Farmer ${i + 1}`, language: "en" });
      assert.equal(r.ok, true);
      created.push(r.profile);
    }
    const sixth = createProfile({ name: "Extra", language: "en" });
    assert.equal(sixth.ok, false);
    assert.equal(sixth.reason, "limit_reached");

    // Corrupt only profile #2's localStorage key.
    ls.setItem(profileStorageKey(created[1].id), "{not valid json!!!");
    const visible = listProfiles();
    assert.equal(visible.length, MAX_PROFILES - 1);
    assert.equal(
      visible.some((p) => p.id === created[0].id),
      true
    );

    // Deleting profile #1 leaves others intact and falls back to guest if active.
    saveActiveProfileId(created[0].id);
    deleteProfile(created[0].id);
    assert.equal(loadActiveProfileId(), GUEST_PROFILE_ID);
    assert.equal(listProfiles().length, MAX_PROFILES - 2);

    deleteAllProfiles();
    assert.equal(listProfiles().length, 0);
    assert.equal(loadActiveProfileId(), GUEST_PROFILE_ID);
  });
});

test("storage failure falls back to in-memory store without crashing and guest flow works", () => {
  const brokenStorage = {
    getItem: () => {
      throw new Error("Quota / blocked");
    },
    setItem: () => {
      throw new Error("Quota / blocked");
    },
    removeItem: () => {
      throw new Error("Quota / blocked");
    },
  };

  withFakeWindow(brokenStorage, () => {
    resetMemoryProgress();
    resetMemoryProfiles();

    assert.equal(loadActiveProfileId(), GUEST_PROFILE_ID);
    const created = createProfile({ name: "Offline", language: "mr" });
    assert.equal(created.ok, true);
    assert.equal(listProfiles().length, 1);

    saveQuizProgressForProfile(created.profile.id, "what_is_frost", 2, 3);
    assert.equal(
      loadProgressForProfile(created.profile.id).bestScores.what_is_frost,
      2
    );
  });
});

test("pre-filled field matches manual selection identically, locked crop (and mango) cannot be restored", () => {
  const savedValid = {
    districtId: "ludhiana",
    latitude: 30.9,
    longitude: 75.86,
    locationLabel: "Ludhiana",
    cropId: "wheat",
    stageId: "flowering",
  };
  const validRes = applySavedFieldToSelection(savedValid, thresholds);
  assert.equal(validRes.ok, true);
  assert.deepEqual(validRes.selection, {
    districtId: "ludhiana",
    latitude: 30.9,
    longitude: 75.86,
    locationLabel: "Ludhiana",
    cropId: "wheat",
    stageId: "flowering",
  });
  assert.equal("status" in validRes.selection, false);

  // Saved mango or locked stage is rejected and never restored.
  const savedMango = { ...savedValid, cropId: "mango", stageId: "bloom" };
  const mangoRes = applySavedFieldToSelection(savedMango, thresholds);
  assert.equal(mangoRes.ok, false);
  assert.equal(mangoRes.reason, "crop_unavailable");
  assert.equal(mangoRes.selection.cropId, "");
  assert.equal(mangoRes.selection.stageId, "");

  const mangoObj = thresholds.crops.find((c) => c.id === "mango");
  assert.equal(isCropSelectable(mangoObj), false);
});

test("no password, email, or phone fields exist, honest labels exist in en/hi/mr, and switch clears screen state", () => {
  const requiredKeys = [
    "profile_bar_label",
    "profile_switch_btn",
    "profile_continue_guest",
    "profile_create_btn",
    "profile_device_warning",
    "profile_delete_one",
    "profile_delete_all",
    "setup_saved_crop_unavailable",
  ];
  for (const key of requiredKeys) {
    assert.ok(i18nEn[key]?.trim(), `en missing ${key}`);
    assert.ok(i18nHi[key]?.trim(), `hi missing ${key}`);
    assert.ok(i18nMr[key]?.trim(), `mr missing ${key}`);
  }
  assert.equal(i18nEn.setup_saved_crop_unavailable, "This crop is not available yet");
  assert.equal(
    i18nEn.profile_device_warning,
    "Saved on this device only. This is not a secure login. Anyone using this phone can open it. If you change phone or clear browser data, it is lost."
  );

  // Confirm ProfileSheet has no password, email, or tel inputs and no window.alert/confirm.
  const sheetSrc = fs.readFileSync(
    path.join(HERE, "components", "ProfileSheet.jsx"),
    "utf8"
  );
  assert.doesNotMatch(sheetSrc, /type=["'](?:password|email|tel)["']/i);
  assert.doesNotMatch(sheetSrc, /window\.(?:alert|confirm)|(?<!\.)\b(?:alert|confirm)\s*\(/);

  // Confirm App.jsx clears on-screen state completely on profile switch and uses EMPTY_SELECTION.
  const appSrc = fs.readFileSync(path.join(HERE, "App.jsx"), "utf8");
  assert.match(appSrc, /setSelection\(\{\s*\.\.\.EMPTY_SELECTION\s*\}\)/);
  assert.match(appSrc, /setPlanResult\(null\)/);
  assert.match(appSrc, /setServerError\(null\)/);
});
