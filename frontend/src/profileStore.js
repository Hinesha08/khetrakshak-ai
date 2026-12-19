/**
 * Device-only profile storage so several farmers can share one phone.
 * Each profile on this device is stored under its own key in localStorage
 * inside try/catch, with an in-memory fallback when storage is unavailable.
 *
 * Strictly zero network calls, zero cookies, no password, no email, no phone.
 * Never changes or decides risk colors, thresholds, or Grey fallback logic.
 */

import { isCropSelectable } from "./cropSearch.js";
import { loadPathshalaProgress, saveQuizProgress } from "./pathshalaStore.js";

export const GUEST_PROFILE_ID = "guest";
export const MAX_PROFILES = 5;
export const MAX_RECENT_FIELDS = 5;
export const MAX_FAVOURITE_FIELDS = 3;

export const PROFILES_INDEX_KEY = "khetrakshak_profiles_index_v1";
export const PROFILE_KEY_PREFIX = "khetrakshak_profile_";
export const ACTIVE_PROFILE_KEY = "khetrakshak_active_profile_v1";
export const GUEST_FIELDS_KEY = "khetrakshak_guest_fields_v1";

const SUPPORTED_LANGS = new Set(["en", "hi", "mr"]);

export const EMPTY_SELECTION = Object.freeze({
  districtId: "",
  latitude: null,
  longitude: null,
  locationLabel: "",
  cropId: "",
  stageId: "",
});

let memoryIndex = [];
let memoryProfiles = {};
let memoryActiveProfileId = GUEST_PROFILE_ID;
let memoryGuestFields = { recentFields: [], favouriteFields: [] };

export function resetMemoryProfiles() {
  memoryIndex = [];
  memoryProfiles = {};
  memoryActiveProfileId = GUEST_PROFILE_ID;
  memoryGuestFields = { recentFields: [], favouriteFields: [] };
}

function getStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function safeReadJson(key) {
  const ls = getStorage();
  if (!ls) return { ok: false, errorType: "unavailable", found: false, data: null };
  let raw;
  try {
    raw = ls.getItem(key);
  } catch {
    return { ok: false, errorType: "unavailable", found: false, data: null };
  }
  if (raw === null) return { ok: true, errorType: null, found: false, data: null };
  try {
    return { ok: true, errorType: null, found: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, errorType: "corrupt", found: true, data: null };
  }
}

function safeWriteJson(key, value) {
  const ls = getStorage();
  if (!ls) return false;
  try {
    ls.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function safeRemoveKey(key) {
  const ls = getStorage();
  if (!ls) return false;
  try {
    ls.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function profileStorageKey(profileId) {
  return `${PROFILE_KEY_PREFIX}${profileId}`;
}

function normalizeLanguage(lang) {
  const code = String(lang || "en").trim().toLowerCase();
  return SUPPORTED_LANGS.has(code) ? code : "en";
}

function sanitizeFieldRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lat = Number(raw.latitude);
  const lon = Number(raw.longitude);
  const cropId = String(raw.cropId || "").trim();
  const stageId = raw.stageId ? String(raw.stageId).trim() : "";
  if (!cropId || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }
  const locationLabel = String(raw.locationLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}`).trim();
  const districtId = raw.districtId ? String(raw.districtId).trim() : "";
  const id = String(raw.id || `${locationLabel}|${lat.toFixed(4)}|${lon.toFixed(4)}|${cropId}|${stageId}`);
  return {
    id,
    locationLabel,
    districtId,
    latitude: Number(lat.toFixed(4)),
    longitude: Number(lon.toFixed(4)),
    cropId,
    stageId,
    checkedAt: raw.checkedAt ? String(raw.checkedAt) : undefined,
  };
}

function normalizeProgress(raw) {
  if (!raw || typeof raw !== "object") {
    return { completed: {}, bestScores: {} };
  }
  return {
    completed: raw.completed && typeof raw.completed === "object" ? { ...raw.completed } : {},
    bestScores: raw.bestScores && typeof raw.bestScores === "object" ? { ...raw.bestScores } : {},
  };
}

function normalizeProfile(raw, expectedId) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = String(raw.id || "").trim();
  if (!id || (expectedId && id !== expectedId)) return null;

  const recentFields = Array.isArray(raw.recentFields)
    ? raw.recentFields.map(sanitizeFieldRecord).filter(Boolean).slice(0, MAX_RECENT_FIELDS)
    : [];
  const favouriteFields = Array.isArray(raw.favouriteFields)
    ? raw.favouriteFields.map(sanitizeFieldRecord).filter(Boolean).slice(0, MAX_FAVOURITE_FIELDS)
    : [];

  return {
    id,
    name: String(raw.name || "").trim().slice(0, 32),
    language: normalizeLanguage(raw.language),
    progress: normalizeProgress(raw.progress),
    recentFields,
    favouriteFields,
    createdAt: raw.createdAt ? String(raw.createdAt) : new Date().toISOString(),
  };
}

function readIndex() {
  const { ok, data } = safeReadJson(PROFILES_INDEX_KEY);
  if (ok && Array.isArray(data)) {
    const clean = data.filter((id) => typeof id === "string" && id.trim() && id !== GUEST_PROFILE_ID);
    memoryIndex = [...clean];
    return clean;
  }
  return [...memoryIndex];
}

function writeIndex(ids) {
  const clean = [...new Set(ids)].slice(0, MAX_PROFILES);
  memoryIndex = [...clean];
  safeWriteJson(PROFILES_INDEX_KEY, clean);
  return clean;
}

export function loadProfileById(profileId) {
  if (!profileId || profileId === GUEST_PROFILE_ID) return null;
  const key = profileStorageKey(profileId);
  const { ok, errorType, data } = safeReadJson(key);
  if (ok && data !== null) {
    const valid = normalizeProfile(data, profileId);
    if (!valid) {
      // Ignore only this corrupt profile without breaking any other profile.
      return null;
    }
    memoryProfiles[profileId] = valid;
    return {
      ...valid,
      progress: normalizeProgress(valid.progress),
      recentFields: [...valid.recentFields],
      favouriteFields: [...valid.favouriteFields],
    };
  }
  // If localStorage contains corrupt JSON/schema for this profile, ignore only this profile.
  if (!ok && errorType === "corrupt") {
    return null;
  }
  // Storage threw/unavailable: use in-memory fallback cleanly.
  const mem = memoryProfiles[profileId];
  return mem
    ? {
        ...mem,
        progress: normalizeProgress(mem.progress),
        recentFields: [...mem.recentFields],
        favouriteFields: [...mem.favouriteFields],
      }
    : null;
}

function saveProfileRecord(profile) {
  const normalized = normalizeProfile(profile, profile.id);
  if (!normalized) return null;
  memoryProfiles[normalized.id] = normalized;
  safeWriteJson(profileStorageKey(normalized.id), normalized);
  return normalized;
}

export function listProfiles() {
  const ids = readIndex();
  const validProfiles = [];
  for (const id of ids) {
    const profile = loadProfileById(id);
    if (profile) {
      validProfiles.push(profile);
    }
  }
  return validProfiles;
}

export function loadActiveProfileId() {
  const { ok, data } = safeReadJson(ACTIVE_PROFILE_KEY);
  const candidate =
    ok && typeof data === "string" && data.trim()
      ? data.trim()
      : memoryActiveProfileId;

  if (!candidate || candidate === GUEST_PROFILE_ID) {
    return GUEST_PROFILE_ID;
  }
  const existing = loadProfileById(candidate);
  if (!existing) {
    memoryActiveProfileId = GUEST_PROFILE_ID;
    safeWriteJson(ACTIVE_PROFILE_KEY, GUEST_PROFILE_ID);
    return GUEST_PROFILE_ID;
  }
  memoryActiveProfileId = candidate;
  return candidate;
}

export function saveActiveProfileId(profileId) {
  const target =
    profileId && profileId !== GUEST_PROFILE_ID && loadProfileById(profileId)
      ? profileId
      : GUEST_PROFILE_ID;
  memoryActiveProfileId = target;
  safeWriteJson(ACTIVE_PROFILE_KEY, target);
  return target;
}

export function createProfile({ name = "", language = "en" } = {}) {
  const existing = listProfiles();
  if (existing.length >= MAX_PROFILES) {
    return { ok: false, reason: "limit_reached", profile: null };
  }

  const indexIds = new Set(readIndex());
  let suffix = existing.length + 1;
  let id = `p${suffix}`;
  while (indexIds.has(id) || memoryProfiles[id]) {
    suffix += 1;
    id = `p${suffix}`;
  }

  const profile = normalizeProfile({
    id,
    name: String(name || "").trim().slice(0, 32),
    language: normalizeLanguage(language),
    progress: { completed: {}, bestScores: {} },
    recentFields: [],
    favouriteFields: [],
    createdAt: new Date().toISOString(),
  });

  saveProfileRecord(profile);
  writeIndex([...readIndex(), profile.id]);
  return { ok: true, reason: null, profile };
}

export function deleteProfile(profileId) {
  if (!profileId || profileId === GUEST_PROFILE_ID) return false;
  delete memoryProfiles[profileId];
  safeRemoveKey(profileStorageKey(profileId));
  const nextIds = readIndex().filter((id) => id !== profileId);
  writeIndex(nextIds);
  if (memoryActiveProfileId === profileId) {
    saveActiveProfileId(GUEST_PROFILE_ID);
  }
  return true;
}

export function deleteAllProfiles() {
  const ids = readIndex();
  for (const id of ids) {
    delete memoryProfiles[id];
    safeRemoveKey(profileStorageKey(id));
  }
  for (const id of Object.keys(memoryProfiles)) {
    delete memoryProfiles[id];
    safeRemoveKey(profileStorageKey(id));
  }
  writeIndex([]);
  saveActiveProfileId(GUEST_PROFILE_ID);
  return true;
}

export function loadProgressForProfile(profileId = GUEST_PROFILE_ID) {
  if (!profileId || profileId === GUEST_PROFILE_ID) {
    return loadPathshalaProgress(GUEST_PROFILE_ID);
  }
  const profile = loadProfileById(profileId);
  return profile ? normalizeProgress(profile.progress) : { completed: {}, bestScores: {} };
}

export function saveQuizProgressForProfile(
  profileId = GUEST_PROFILE_ID,
  lessonId,
  score,
  total
) {
  if (!profileId || profileId === GUEST_PROFILE_ID) {
    return saveQuizProgress(lessonId, score, total, GUEST_PROFILE_ID);
  }
  const profile = loadProfileById(profileId);
  if (!profile) {
    return { completed: {}, bestScores: {}, lastScore: score, total };
  }
  const prevBest = Number(profile.progress.bestScores[lessonId] ?? 0);
  const nextProgress = {
    completed: {
      ...profile.progress.completed,
      [lessonId]: true,
    },
    bestScores: {
      ...profile.progress.bestScores,
      [lessonId]: Math.max(prevBest, score),
    },
  };
  saveProfileRecord({
    ...profile,
    progress: nextProgress,
  });
  return { ...nextProgress, lastScore: score, total };
}

function loadGuestFields() {
  const { ok, data } = safeReadJson(GUEST_FIELDS_KEY);
  if (ok && data && typeof data === "object") {
    const clean = {
      recentFields: Array.isArray(data.recentFields)
        ? data.recentFields.map(sanitizeFieldRecord).filter(Boolean).slice(0, MAX_RECENT_FIELDS)
        : [],
      favouriteFields: Array.isArray(data.favouriteFields)
        ? data.favouriteFields.map(sanitizeFieldRecord).filter(Boolean).slice(0, MAX_FAVOURITE_FIELDS)
        : [],
    };
    memoryGuestFields = clean;
    return clean;
  }
  return {
    recentFields: [...memoryGuestFields.recentFields],
    favouriteFields: [...memoryGuestFields.favouriteFields],
  };
}

function saveGuestFields(nextFields) {
  memoryGuestFields = {
    recentFields: nextFields.recentFields.slice(0, MAX_RECENT_FIELDS),
    favouriteFields: nextFields.favouriteFields.slice(0, MAX_FAVOURITE_FIELDS),
  };
  safeWriteJson(GUEST_FIELDS_KEY, memoryGuestFields);
}

export function getFieldsForProfile(profileId = GUEST_PROFILE_ID) {
  if (!profileId || profileId === GUEST_PROFILE_ID) {
    return loadGuestFields();
  }
  const profile = loadProfileById(profileId);
  if (!profile) {
    return { recentFields: [], favouriteFields: [] };
  }
  return {
    recentFields: [...profile.recentFields],
    favouriteFields: [...profile.favouriteFields],
  };
}

export function recordRecentField(profileId = GUEST_PROFILE_ID, selection, thresholdsData) {
  const crop = (thresholdsData?.crops || []).find((c) => c.id === selection?.cropId);
  if (!crop || !isCropSelectable(crop)) {
    return getFieldsForProfile(profileId).recentFields;
  }
  const record = sanitizeFieldRecord({
    ...selection,
    checkedAt: new Date().toISOString(),
  });
  if (!record) return getFieldsForProfile(profileId).recentFields;

  if (!profileId || profileId === GUEST_PROFILE_ID) {
    const current = loadGuestFields();
    const deduped = current.recentFields.filter((f) => f.id !== record.id);
    const nextRecent = [record, ...deduped].slice(0, MAX_RECENT_FIELDS);
    saveGuestFields({ ...current, recentFields: nextRecent });
    return nextRecent;
  }

  const profile = loadProfileById(profileId);
  if (!profile) return [];
  const deduped = profile.recentFields.filter((f) => f.id !== record.id);
  const nextRecent = [record, ...deduped].slice(0, MAX_RECENT_FIELDS);
  saveProfileRecord({ ...profile, recentFields: nextRecent });
  return nextRecent;
}

export function toggleFavouriteField(profileId = GUEST_PROFILE_ID, selection, thresholdsData) {
  const crop = (thresholdsData?.crops || []).find((c) => c.id === selection?.cropId);
  if (!crop || !isCropSelectable(crop)) {
    return {
      ok: false,
      reason: "crop_unavailable",
      favourites: getFieldsForProfile(profileId).favouriteFields,
    };
  }
  const record = sanitizeFieldRecord(selection);
  if (!record) {
    return {
      ok: false,
      reason: "invalid_field",
      favourites: getFieldsForProfile(profileId).favouriteFields,
    };
  }

  const current = getFieldsForProfile(profileId);
  const exists = current.favouriteFields.some((f) => f.id === record.id);
  let nextFavs;
  if (exists) {
    nextFavs = current.favouriteFields.filter((f) => f.id !== record.id);
  } else {
    if (current.favouriteFields.length >= MAX_FAVOURITE_FIELDS) {
      return {
        ok: false,
        reason: "limit_reached",
        favourites: current.favouriteFields,
      };
    }
    nextFavs = [record, ...current.favouriteFields];
  }

  if (!profileId || profileId === GUEST_PROFILE_ID) {
    saveGuestFields({ ...current, favouriteFields: nextFavs });
  } else {
    const profile = loadProfileById(profileId);
    if (profile) {
      saveProfileRecord({ ...profile, favouriteFields: nextFavs });
    }
  }
  return { ok: true, reason: null, favourites: nextFavs };
}

/**
 * Restore a recent or saved favourite field into Crop Setup without automatically
 * triggering an assessment. Rejects locked or removed crops safely.
 */
export function applySavedFieldToSelection(savedField, thresholdsData) {
  if (!savedField || typeof savedField !== "object") {
    return { ok: false, reason: "invalid_field", selection: { ...EMPTY_SELECTION } };
  }

  const lat = Number(savedField.latitude);
  const lon = Number(savedField.longitude);
  const baseLocation = {
    districtId: savedField.districtId ? String(savedField.districtId) : "",
    latitude: Number.isFinite(lat) ? Number(lat.toFixed(4)) : null,
    longitude: Number.isFinite(lon) ? Number(lon.toFixed(4)) : null,
    locationLabel: String(savedField.locationLabel || "").trim(),
  };

  const matchedCrop = (thresholdsData?.crops || []).find(
    (c) => c.id === savedField.cropId
  );
  if (!matchedCrop || !isCropSelectable(matchedCrop)) {
    return {
      ok: false,
      reason: "crop_unavailable",
      selection: {
        ...baseLocation,
        cropId: "",
        stageId: "",
      },
    };
  }

  const stages = matchedCrop.stages || matchedCrop.parts || [];
  let nextStageId = "";
  if (stages.length > 0) {
    const matchedStage = stages.find(
      (s) => s.id === savedField.stageId && !s.needs_expert_review
    );
    if (!matchedStage) {
      return {
        ok: false,
        reason: "crop_unavailable",
        selection: {
          ...baseLocation,
          cropId: "",
          stageId: "",
        },
      };
    }
    nextStageId = matchedStage.id;
  }

  return {
    ok: true,
    reason: null,
    selection: {
      ...baseLocation,
      cropId: matchedCrop.id,
      stageId: nextStageId,
    },
  };
}
