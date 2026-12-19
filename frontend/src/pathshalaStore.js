/**
 * Pure helpers and safe offline storage for Kisan Pathshala progress, glossary search,
 * and runtime danger-threshold lookup from crop_thresholds.json.
 * Never touches or influences risk assessment colors.
 */

export const PATHSHALA_STORAGE_KEY = "khetrakshak_pathshala_v1";

let memoryFallback = { completed: {}, bestScores: {} };

export function resetMemoryProgress() {
  memoryFallback = { completed: {}, bestScores: {} };
}

export function loadPathshalaProgress(profileId = "guest", readerFn = null) {
  if (typeof readerFn === "function" && profileId !== "guest") {
    return readerFn(profileId);
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(PATHSHALA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            completed: parsed.completed || {},
            bestScores: parsed.bestScores || {},
          };
        }
      }
    }
  } catch {
    // Fall back to in-memory store when localStorage is unavailable or blocked.
  }
  return {
    completed: { ...memoryFallback.completed },
    bestScores: { ...memoryFallback.bestScores },
  };
}

export function saveQuizProgress(
  lessonId,
  score,
  total,
  profileId = "guest",
  updaterFn = null
) {
  if (typeof updaterFn === "function" && profileId !== "guest") {
    return updaterFn(profileId, lessonId, score, total);
  }
  const current = loadPathshalaProgress("guest");
  const prevBest = Number(current.bestScores[lessonId] ?? 0);
  const nextBest = Math.max(prevBest, score);
  const next = {
    completed: {
      ...current.completed,
      [lessonId]: true,
    },
    bestScores: {
      ...current.bestScores,
      [lessonId]: nextBest,
    },
  };

  memoryFallback = next;

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(PATHSHALA_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors; memoryFallback preserves session progress.
  }

  return { ...next, lastScore: score, total };
}

export function getLessonIdForResult(status) {
  if (status === "red") return "tonight_actions";
  if (status === "yellow") return "reading_colors";
  return null;
}

export function filterGlossary(glossary = [], query = "", lang = "en") {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return glossary;

  return glossary.filter((entry) => {
    const fields = [
      entry.id,
      entry.term?.[lang],
      entry.term?.en,
      entry.term?.hi,
      entry.term?.mr,
      entry.what_it_means?.[lang],
      entry.what_it_means?.en,
      entry.what_you_see?.[lang],
      entry.what_you_see?.en,
      entry.why_cold_matters?.[lang],
      entry.why_cold_matters?.en,
      entry.local_name?.hi,
      entry.local_name?.mr,
    ];
    return fields.some((val) => val && String(val).toLowerCase().includes(q));
  });
}

function formatTempC(value) {
  return `${Number(value)}°C`;
}

/**
 * Compute a glossary term's danger temperature text directly from crop_thresholds.json
 * at display time so the glossary can never drift out of sync with the risk engine.
 */
export function getGlossaryDangerInfo(termId, thresholdsData, t = {}) {
  const crops = thresholdsData?.crops || [];
  const hrs = t.glossary_hours_unit || "hrs";
  const below = t.glossary_below || "below";
  const reviewLabel = t.setup_needs_expert_review || "Needs expert review";
  const soonLabel = t.status_soon || "Data being validated";
  const k10Label = t.glossary_bud_kill_10 || "10% bud kill";
  const k90Label = t.glossary_bud_kill_90 || "90% bud kill";

  const cropMatch = crops.find((c) => c.id === termId);
  if (cropMatch) {
    if (cropMatch.id === "potato" && Array.isArray(cropMatch.rules)) {
      return cropMatch.rules
        .map((r) =>
          r.min_hours > 0
            ? `${below} ${formatTempC(r.threshold_c)} (${r.min_hours} ${hrs})`
            : `${below} ${formatTempC(r.threshold_c)}`
        )
        .join(" / ");
    }

    if (cropMatch.id === "sugarcane" && Array.isArray(cropMatch.levels)) {
      const yellowLvl = cropMatch.levels.find((l) => l.color === "yellow");
      const redLvls = cropMatch.levels.filter((l) => l.color === "red");
      const minRed = Math.min(...redLvls.map((l) => l.min_c));
      const maxRed = Math.max(...redLvls.map((l) => l.max_c));
      const yellowPart = yellowLvl
        ? `${t.color_yellow || "Yellow"}: ${formatTempC(yellowLvl.min_c)}..${formatTempC(yellowLvl.max_c)}`
        : "";
      const redPart = `${t.color_red || "Red"}: ${formatTempC(maxRed)}..${formatTempC(minRed)}`;
      return [yellowPart, redPart].filter(Boolean).join(" | ");
    }

    if (Array.isArray(cropMatch.stages) && cropMatch.stages.length > 0) {
      const values = cropMatch.stages
        .map((s) => (s.threshold_c !== undefined ? s.threshold_c : s.kill10_c))
        .filter((v) => v !== undefined);
      const minVal = Math.min(...values);
      const maxVal = Math.max(...values);
      const dur = cropMatch.duration_hours ? ` (${cropMatch.duration_hours} ${hrs})` : "";
      return `${formatTempC(minVal)}..${formatTempC(maxVal)}${dur}`;
    }

    if (Array.isArray(cropMatch.parts) && cropMatch.parts.length > 0) {
      const ruleTemps = cropMatch.parts
        .filter((p) => !p.needs_expert_review && Array.isArray(p.rules))
        .flatMap((p) =>
          p.rules
            .filter((r) => !String(r.effect || "").toLowerCase().startsWith("no "))
            .map((r) => r.threshold_c)
        );
      if (ruleTemps.length > 0) {
        return `${formatTempC(Math.min(...ruleTemps))}..${formatTempC(Math.max(...ruleTemps))}`;
      }
    }

    if (Array.isArray(cropMatch.categories) && cropMatch.categories.length > 0) {
      const values = cropMatch.categories.map((cat) => cat.threshold_c);
      return `${formatTempC(Math.min(...values))}..${formatTempC(Math.max(...values))} — ${soonLabel}`;
    }
  }

  for (const crop of crops) {
    for (const item of crop.stages || []) {
      if (item.id === termId) {
        if (item.threshold_c !== undefined) {
          return `${formatTempC(item.threshold_c)} (${crop.duration_hours} ${hrs})`;
        }
        if (item.kill10_c !== undefined) {
          const dur = crop.duration_hours ? ` (${crop.duration_hours} ${hrs})` : "";
          return `${k10Label}: ${formatTempC(item.kill10_c)} | ${k90Label}: ${formatTempC(item.kill90_c)}${dur}`;
        }
      }
    }

    for (const part of crop.parts || []) {
      if (part.id === termId) {
        if (part.needs_expert_review) {
          return reviewLabel;
        }
        const damaging = (part.rules || []).filter(
          (r) => !String(r.effect || "").toLowerCase().startsWith("no ")
        );
        if (damaging.length > 0) {
          const temps = [...new Set(damaging.map((r) => r.threshold_c))];
          const hours = [...new Set(damaging.map((r) => r.hours))];
          const tempStr =
            temps.length === 1
              ? formatTempC(temps[0])
              : `${formatTempC(Math.min(...temps))}..${formatTempC(Math.max(...temps))}`;
          const hrsStr =
            hours.length === 1
              ? `${hours[0]} ${hrs}`
              : `${Math.min(...hours)}–${Math.max(...hours)} ${hrs}`;
          return `${tempStr} (${hrsStr})`;
        }
      }
    }

    for (const cat of crop.categories || []) {
      if (cat.id === termId) {
        return `${formatTempC(cat.threshold_c)} — ${soonLabel}`;
      }
    }
  }

  return null;
}
