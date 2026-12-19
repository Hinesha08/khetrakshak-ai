/**
 * Open-Meteo Geocoding client and offline-safe last-place storage.
 * Official docs: https://open-meteo.com/en/docs/geocoding-api
 *
 * Privacy: sends only the typed place query (and language) to Open-Meteo.
 * Never auto-selects a result, never runs in Demo mode, and never touches risk colors.
 */

export const GEOCODING_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
export const GEOCODE_COUNT = 8;
export const GEOCODE_COUNTRY_CODE = "IN";
export const GEOCODE_TIMEOUT_MS = 10000;
export const GEOCODE_DEBOUNCE_MS = 400;
export const LAST_PLACE_STORAGE_KEY = "khetrakshak_last_place_v1";

const SUPPORTED_LANGUAGES = new Set(["en", "hi", "mr"]);

let memoryPlaceFallback = null;

export class GeocodeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GeocodeError";
    this.code = code; // "timeout" | "http" | "network"
  }
}

export function resetMemoryPlace() {
  memoryPlaceFallback = null;
}

export function loadLastChosenPlace() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(LAST_PLACE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const normalized = normalizePlaceResult(parsed);
        if (normalized) return normalized;
      }
    }
  } catch {
    // Fall back to in-memory store when localStorage is unavailable or blocked.
  }
  return memoryPlaceFallback ? { ...memoryPlaceFallback } : null;
}

export function saveLastChosenPlace(place) {
  const normalized = normalizePlaceResult(place);
  if (!normalized) return null;

  memoryPlaceFallback = { ...normalized };

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(
        LAST_PLACE_STORAGE_KEY,
        JSON.stringify(normalized)
      );
    }
  } catch {
    // Ignore storage errors; memoryPlaceFallback keeps the value in-session.
  }

  return normalized;
}

export function buildGeocodeUrl(query, language = "en") {
  const lang = SUPPORTED_LANGUAGES.has(String(language || "").toLowerCase())
    ? String(language).toLowerCase()
    : "en";
  const url = new URL(GEOCODING_ENDPOINT);
  url.searchParams.set("name", String(query || "").trim());
  url.searchParams.set("count", String(GEOCODE_COUNT));
  url.searchParams.set("language", lang);
  url.searchParams.set("countryCode", GEOCODE_COUNTRY_CODE);
  url.searchParams.set("format", "json");
  return url.toString();
}

export function normalizePlaceResult(item) {
  if (!item || typeof item !== "object") return null;
  const name = String(item.name || "").trim();
  const latitude = Number(item.latitude);
  const longitude = Number(item.longitude);
  if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  const state = String(item.state || item.admin1 || "").trim();
  const rawAdmin =
    item.districtOrAdmin || item.admin2 || item.admin3 || item.admin4 || "";
  const adminClean = String(rawAdmin).trim();
  const districtOrAdmin =
    adminClean && adminClean !== name && adminClean !== state ? adminClean : "";

  return {
    id: item.id ?? `${name}-${latitude}-${longitude}`,
    name,
    districtOrAdmin,
    state,
    latitude,
    longitude,
  };
}

export function buildPlaceSelection(place, currentSelection = {}) {
  const normalized = normalizePlaceResult(place);
  if (!normalized) return currentSelection;

  return {
    ...currentSelection,
    districtId: "",
    latitude: Number(normalized.latitude.toFixed(4)),
    longitude: Number(normalized.longitude.toFixed(4)),
    locationLabel: normalized.state
      ? `${normalized.name}, ${normalized.state}`
      : normalized.name,
  };
}

export async function searchPlaces({
  query,
  language = "en",
  mode = "live",
  signal,
  fetchFn = globalThis.fetch,
  timeoutMs = GEOCODE_TIMEOUT_MS,
}) {
  // Demo mode works offline and never calls the geocoding API.
  if (mode !== "live") {
    return [];
  }

  const trimmed = String(query || "").trim();
  if (trimmed.length < 2) {
    return [];
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timerFn =
    typeof window !== "undefined" && window.setTimeout
      ? window.setTimeout
      : setTimeout;
  const clearFn =
    typeof window !== "undefined" && window.clearTimeout
      ? window.clearTimeout
      : clearTimeout;

  const timer = timerFn(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchFn(buildGeocodeUrl(trimmed, language), {
      method: "GET",
      signal: controller.signal,
    });

    if (!response || !response.ok) {
      throw new GeocodeError(
        "http",
        `Place search returned HTTP ${response?.status || "error"}`
      );
    }

    const data = await response.json();
    if (!data || typeof data !== "object") {
      throw new GeocodeError("http", "Unexpected place search response.");
    }

    const rawResults = Array.isArray(data.results) ? data.results : [];
    return rawResults.map(normalizePlaceResult).filter(Boolean).slice(0, GEOCODE_COUNT);
  } catch (err) {
    if (err instanceof GeocodeError) {
      throw err;
    }
    if (err?.name === "AbortError") {
      if (timedOut) {
        throw new GeocodeError("timeout", "Place search timed out after 10 seconds.");
      }
      throw err;
    }
    throw new GeocodeError("network", "Could not search places.");
  } finally {
    clearFn(timer);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
