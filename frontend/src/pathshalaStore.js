/**
 * Pure helpers and safe offline storage for Kisan Pathshala progress and glossary search.
 * Never touches or influences risk assessment colors.
 */

export const PATHSHALA_STORAGE_KEY = "khetrakshak_pathshala_v1";

let memoryFallback = { completed: {}, bestScores: {} };

export function resetMemoryProgress() {
  memoryFallback = { completed: {}, bestScores: {} };
}

export function loadPathshalaProgress() {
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

export function saveQuizProgress(lessonId, score, total) {
  const current = loadPathshalaProgress();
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
      entry.definition?.[lang],
      entry.definition?.en,
    ];
    return fields.some((val) => val && String(val).toLowerCase().includes(q));
  });
}
