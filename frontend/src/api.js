import { API_URL } from "./config";

const REQUEST_TIMEOUT_MS = 15000;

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
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    return await response.json();
  } finally {
    window.clearTimeout(timer);
  }
}

export function fetchCropsCatalog() {
  return postAction({ action: "crops" });
}

export function fetchFrostPlan({ crop, stage, latitude, longitude, language, district }) {
  return postAction({
    action: "frost_plan",
    crop,
    stage: stage || null,
    latitude,
    longitude,
    language,
    district: district || undefined,
  });
}
