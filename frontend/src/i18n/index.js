/**
 * NOTE: Hindi (hi.json) and Marathi (mr.json) translations were drafted for
 * early prototype testing and MUST be reviewed by a native speaker before the demo.
 */
import en from "./en.json";
import hi from "./hi.json";
import mr from "./mr.json";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
];

export const TRANSLATIONS = { en, hi, mr };

export const LANG_STORAGE_KEY = "khetrakshak_language";

export function getSavedLanguage() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && TRANSLATIONS[saved]) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return null;
}

export function saveLanguage(code) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch {
    // Ignore storage access errors.
  }
}
