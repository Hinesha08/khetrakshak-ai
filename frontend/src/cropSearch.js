/**
 * Pure helper for filtering active and locked crops on the Crop Setup screen.
 * Uses only names already present in the i18n files and crop data.
 * Never changes risk color, thresholds, or Grey fallback logic.
 */

export const ENABLED_CROP_IDS = new Set([
  "wheat",
  "apple",
  "potato",
  "citrus",
  "sugarcane",
]);

export function isCropSelectable(crop) {
  if (!crop || crop.id === "mango" || crop.needs_expert_review) return false;
  return typeof crop.enabled === "boolean"
    ? crop.enabled
    : ENABLED_CROP_IDS.has(crop.id);
}

function getSearchableCropNames(crop, translationsMap = {}) {
  const candidates = [crop?.id, crop?.name, crop?.name_en];
  for (const dict of Object.values(translationsMap)) {
    const localized = dict?.crop_names?.[crop?.id];
    if (localized) candidates.push(localized);
  }
  return candidates
    .filter(Boolean)
    .map((text) => String(text).trim().toLowerCase());
}

export function filterCropsForSetup(
  thresholdsData,
  query = "",
  translationsMap = {}
) {
  const allCrops = thresholdsData?.crops || [];
  const enabledCrops = allCrops.filter((c) => isCropSelectable(c));
  const lockedCrops = [
    ...allCrops.filter((c) => !isCropSelectable(c)),
    ...(thresholdsData?.coming_soon || []),
  ];

  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return {
      hasQuery: false,
      activeCrops: enabledCrops,
      lockedCrops,
      noMatch: false,
    };
  }

  const matches = (crop) =>
    getSearchableCropNames(crop, translationsMap).some((name) =>
      name.includes(q)
    );

  const matchingActive = enabledCrops.filter(matches);
  const matchingLocked = lockedCrops.filter(matches);

  return {
    hasQuery: true,
    activeCrops: matchingActive,
    lockedCrops: matchingLocked,
    noMatch: matchingActive.length === 0 && matchingLocked.length === 0,
  };
}
