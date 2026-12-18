import { API_URL } from "./config.js";

const REQUEST_TIMEOUT_MS = 10000;
const VALID_STATUSES = new Set(["red", "yellow", "green", "grey"]);

export class ApiRequestError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code; // "timeout" | "http" | "unreachable"
  }
}

async function postAction(payload) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ApiRequestError("http", `Server returned HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data || typeof data !== "object") {
      throw new ApiRequestError("http", "Server returned an unexpected response.");
    }
    return data;
  } catch (err) {
    if (err instanceof ApiRequestError) {
      throw err;
    }
    if (err?.name === "AbortError") {
      throw new ApiRequestError("timeout", "Server request timed out after 10 seconds.");
    }
    throw new ApiRequestError("unreachable", "Could not reach the backend server.");
  } finally {
    window.clearTimeout(timer);
  }
}

export function fetchCropsCatalog() {
  return postAction({ action: "crops" });
}

/**
 * Load crop dropdown metadata from the backend when available, or fall back
 * silently to the bundled crop_thresholds.json without showing an offline banner
 * before any Live assessment request has actually failed.
 */
export async function loadCropsOrFallback(
  fallbackCatalog,
  fetchFn = fetchCropsCatalog
) {
  try {
    const data = await fetchFn();
    if (data && Array.isArray(data.crops)) {
      return { catalog: data, showOfflineBanner: false };
    }
  } catch {
    // Use bundled crop list silently; only Live frost_plan failures show the banner.
  }
  return { catalog: fallbackCatalog, showOfflineBanner: false };
}

export async function fetchFrostPlan({
  crop,
  stage,
  latitude,
  longitude,
  language,
  district,
}) {
  const data = await postAction({
    action: "frost_plan",
    crop,
    stage: stage || null,
    latitude,
    longitude,
    language,
    district: district || undefined,
  });

  if (!VALID_STATUSES.has(data.status)) {
    throw new ApiRequestError("http", "Backend did not return a valid risk status.");
  }
  return data;
}
