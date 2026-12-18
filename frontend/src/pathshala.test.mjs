import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  filterGlossary,
  getGlossaryDangerInfo,
  getLessonIdForResult,
  loadPathshalaProgress,
  resetMemoryProgress,
  saveQuizProgress,
} from "./pathshalaStore.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..");
const LANGS = ["en", "hi", "mr"];

const content = JSON.parse(
  fs.readFileSync(path.join(HERE, "data", "pathshala_content.json"), "utf8")
);
const sharedContent = JSON.parse(
  fs.readFileSync(
    path.join(REPO_ROOT, "data", "lessons", "pathshala_content.json"),
    "utf8"
  )
);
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

function countWords(text) {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

test("frontend and repo-level pathshala_content.json are identical", () => {
  assert.deepEqual(content, sharedContent);
});

test("every lesson, quiz question, and glossary term has en, hi, mr text and required fields", () => {
  assert.equal(content.meta?.reviewed_by_expert, false);
  assert.equal(Array.isArray(content.lessons), true);
  assert.equal(content.lessons.length, 7);

  const expectedLessonIds = [
    "what_is_frost",
    "radiation_frost",
    "reading_colors",
    "tonight_actions",
    "sensitive_stages",
    "after_frost",
    "forecast_vs_field",
  ];
  assert.deepEqual(
    content.lessons.map((l) => l.id),
    expectedLessonIds
  );
  assert.equal(
    content.lessons.some(
      (l) =>
        l.id === "app_limits" ||
        String(l.title?.en || "").toLowerCase().includes("what this app cannot do")
    ),
    false,
    "Old 'What this app cannot do' lesson must be removed"
  );

  for (const lesson of content.lessons) {
    assert.ok(lesson.id, "lesson missing id");
    assert.equal(lesson.reviewed_by_expert, false);

    for (const lang of LANGS) {
      assert.ok(lesson.title?.[lang]?.trim(), `${lesson.id} missing title.${lang}`);
      assert.equal(
        Array.isArray(lesson.points?.[lang]),
        true,
        `${lesson.id} missing points.${lang}`
      );
      assert.ok(
        lesson.points[lang].length >= 3 && lesson.points[lang].length <= 5,
        `${lesson.id} points.${lang} must have 3-5 items`
      );
      for (const pt of lesson.points[lang]) {
        assert.ok(String(pt).trim(), `${lesson.id} empty point in ${lang}`);
        const sentences = String(pt)
          .split(/[.।]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const s of sentences) {
          assert.ok(
            countWords(s) <= 15,
            `${lesson.id} (${lang}) point sentence exceeds 15 words (${countWords(s)}): ${s}`
          );
        }
      }
      assert.ok(
        lesson.do_tonight?.[lang]?.trim(),
        `${lesson.id} missing do_tonight.${lang}`
      );
      assert.ok(
        lesson.remember?.[lang]?.trim(),
        `${lesson.id} missing remember.${lang}`
      );

      const lessonWords =
        countWords(lesson.title[lang]) +
        lesson.points[lang].reduce((sum, s) => sum + countWords(s), 0) +
        countWords(lesson.do_tonight[lang]) +
        countWords(lesson.remember[lang]);
      assert.ok(
        lessonWords < 120,
        `${lesson.id} (${lang}) has ${lessonWords} words, expected < 120`
      );
    }

    assert.equal(Array.isArray(lesson.quiz), true);
    assert.equal(lesson.quiz.length, 3, `${lesson.id} must have 3 quiz questions`);
    for (const q of lesson.quiz) {
      for (const lang of LANGS) {
        assert.ok(q.question?.[lang]?.trim(), `${lesson.id} quiz missing question.${lang}`);
        assert.ok(
          q.explanation?.[lang]?.trim(),
          `${lesson.id} quiz missing explanation.${lang}`
        );
      }
    }
  }

  assert.equal(Array.isArray(content.glossary), true);
  assert.ok(content.glossary.length > 0);
  for (const entry of content.glossary) {
    assert.ok(entry.id, "glossary entry missing id");
    assert.ok(
      entry.source_region === "India" || entry.source_region === "non-India",
      `${entry.id} missing valid source_region`
    );

    for (const lang of LANGS) {
      assert.ok(entry.term?.[lang]?.trim(), `${entry.id} missing term.${lang}`);
      assert.ok(
        entry.what_it_means?.[lang]?.trim(),
        `${entry.id} missing what_it_means.${lang}`
      );
      assert.ok(
        entry.what_you_see?.[lang]?.trim(),
        `${entry.id} missing what_you_see.${lang}`
      );

      if (entry.why_cold_matters) {
        assert.ok(
          entry.why_cold_matters?.[lang]?.trim(),
          `${entry.id} missing why_cold_matters.${lang}`
        );
      }

      // Max 15 words per sentence in plain glossary explanations.
      for (const field of ["what_it_means", "what_you_see", "why_cold_matters"]) {
        const text = entry[field]?.[lang];
        if (!text) continue;
        const sentences = String(text)
          .split(/[.।]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const s of sentences) {
          const words = countWords(s);
          assert.ok(
            words <= 15,
            `${entry.id}.${field}.${lang} sentence exceeds 15 words (${words}): ${s}`
          );
        }
      }
    }
  }

  // Ensure glossary UI labels exist in en, hi, mr.
  const requiredGlossaryKeys = [
    "glossary_what_it_means",
    "glossary_what_you_see",
    "glossary_why_cold_matters",
    "glossary_local_name",
    "glossary_danger_label",
    "glossary_non_india_tag",
    "lesson_related_glossary",
    "forecast_honest_note",
  ];
  for (const key of requiredGlossaryKeys) {
    assert.ok(i18nEn[key]?.trim(), `en.json missing ${key}`);
    assert.ok(i18nHi[key]?.trim(), `hi.json missing ${key}`);
    assert.ok(i18nMr[key]?.trim(), `mr.json missing ${key}`);
  }
  assert.equal(
    i18nEn.glossary_danger_label,
    "Danger temperature used by this app (from the crop data)"
  );
  assert.equal(
    i18nEn.forecast_honest_note,
    "This is a forecast, not a guarantee. Grey means not enough data, not safe. Check with your local KVK or IMD advisory."
  );

  // Confirm Lesson 5 links only to real glossary entries.
  const glossaryIds = new Set(content.glossary.map((g) => g.id));
  const stageLesson = content.lessons.find((l) => l.id === "sensitive_stages");
  assert.ok(Array.isArray(stageLesson?.related_glossary_ids) && stageLesson.related_glossary_ids.length > 0);
  for (const gid of stageLesson.related_glossary_ids) {
    assert.ok(glossaryIds.has(gid), `sensitive_stages unknown glossary link ${gid}`);
  }
});

test("every lesson and glossary entry has at least one source with a URL", () => {
  for (const lesson of content.lessons) {
    assert.equal(Array.isArray(lesson.sources), true);
    assert.ok(lesson.sources.length >= 1, `${lesson.id} must have >= 1 source`);
    for (const src of lesson.sources) {
      assert.ok(src.name?.trim(), `${lesson.id} source missing name`);
      assert.match(src.url || "", /^https?:\/\/.+/, `${lesson.id} source missing URL`);
    }
  }

  for (const entry of content.glossary) {
    assert.equal(Array.isArray(entry.sources), true);
    assert.ok(entry.sources.length >= 1, `${entry.id} must have >= 1 source`);
    for (const src of entry.sources) {
      assert.ok(src.name?.trim(), `${entry.id} source missing name`);
      assert.match(src.url || "", /^https?:\/\/.+/, `${entry.id} source missing URL`);
    }
  }
});

test("no temperature digits appear inside glossary explanation text", () => {
  for (const entry of content.glossary) {
    for (const lang of LANGS) {
      for (const field of [
        "term",
        "what_it_means",
        "what_you_see",
        "why_cold_matters",
      ]) {
        const val = entry[field]?.[lang];
        if (!val) continue;
        assert.equal(
          /\d|°/.test(val),
          false,
          `Unexpected digit or degree symbol in glossary ${entry.id}.${field}.${lang}: ${val}`
        );
      }
    }
  }
});

test("every quiz question has exactly 3 options per language and one valid correctIndex", () => {
  for (const lesson of content.lessons) {
    for (const [idx, q] of lesson.quiz.entries()) {
      for (const lang of LANGS) {
        assert.equal(
          Array.isArray(q.options?.[lang]),
          true,
          `${lesson.id} q${idx} missing options.${lang}`
        );
        assert.equal(
          q.options[lang].length,
          3,
          `${lesson.id} q${idx} options.${lang} must have length 3`
        );
        for (const opt of q.options[lang]) {
          assert.ok(String(opt).trim(), `${lesson.id} q${idx} empty option in ${lang}`);
        }
      }
      assert.equal(Number.isInteger(q.correctIndex), true);
      assert.ok(
        q.correctIndex >= 0 && q.correctIndex < 3,
        `${lesson.id} q${idx} invalid correctIndex ${q.correctIndex}`
      );
    }
  }
});

test("no forbidden pesticide, dose, or chemical measurement terms appear in any language text", () => {
  const forbiddenPatterns = [
    /\bpesticide\s+dose\b/i,
    /\bml\/lit(?:re|er)\b/i,
    /\bml\/l\b/i,
    /\bgram\/lit(?:re|er)\b/i,
    /\bgm\/l\b/i,
    /\bdosage\b/i,
    /\bfungicide\b/i,
    /\binsecticide\b/i,
    /\bherbicide\b/i,
    /\b\d+(?:\.\d+)?\s*mg\b/i,
    /\b\d+(?:\.\d+)?\s*ml\b/i,
  ];

  const allStrings = [];
  for (const lesson of content.lessons) {
    for (const lang of LANGS) {
      allStrings.push(
        lesson.title[lang],
        ...lesson.points[lang],
        lesson.do_tonight[lang],
        lesson.remember[lang]
      );
    }
    for (const q of lesson.quiz) {
      for (const lang of LANGS) {
        allStrings.push(q.question[lang], ...q.options[lang], q.explanation[lang]);
      }
    }
  }
  for (const entry of content.glossary) {
    for (const lang of LANGS) {
      allStrings.push(
        entry.term[lang],
        entry.what_it_means[lang],
        entry.what_you_see[lang],
        entry.why_cold_matters?.[lang] || ""
      );
    }
  }

  for (const text of allStrings) {
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(text),
        false,
        `Forbidden pattern ${pattern} matched in: ${text}`
      );
    }
  }
});

test("every active crop and stage/part/category term in crop_thresholds.json has a glossary entry", () => {
  const glossaryIds = new Set(content.glossary.map((g) => g.id));

  for (const crop of thresholds.crops) {
    assert.ok(glossaryIds.has(crop.id), `Missing glossary entry for crop '${crop.id}'`);
    const items = [
      ...(crop.stages || []),
      ...(crop.parts || []),
      ...(crop.categories || []),
    ];
    for (const item of items) {
      assert.ok(
        glossaryIds.has(item.id),
        `Missing glossary entry for '${crop.id}.${item.id}'`
      );
    }
  }
});

test("Learn link, glossary '?' help, runtime danger lookup, and store never change risk color", () => {
  // getLessonIdForResult only maps a status to a lesson ID (never returns or mutates a status).
  assert.equal(getLessonIdForResult("red"), "tonight_actions");
  assert.equal(getLessonIdForResult("yellow"), "reading_colors");
  assert.equal(getLessonIdForResult("green"), null);
  assert.equal(getLessonIdForResult("grey"), null);

  // Runtime danger threshold reads directly from crop_thresholds.json.
  assert.equal(
    getGlossaryDangerInfo("flowering", thresholds, i18nEn),
    "-1.1°C (2 hrs)"
  );
  assert.equal(
    getGlossaryDangerInfo("bloom", thresholds, i18nEn),
    "10% bud kill: -2.2°C | 90% bud kill: -3.9°C (0.5 hrs)"
  );
  assert.equal(
    getGlossaryDangerInfo("flowers", thresholds, i18nEn),
    i18nEn.setup_needs_expert_review
  );
  assert.ok(
    getGlossaryDangerInfo("potato", thresholds, i18nEn).includes("0°C")
  );

  // Quiz score persistence works in-memory when localStorage is absent.
  resetMemoryProgress();
  const saved = saveQuizProgress("what_is_frost", 2, 3);
  assert.equal(saved.completed.what_is_frost, true);
  assert.equal(saved.bestScores.what_is_frost, 2);
  const loaded = loadPathshalaProgress();
  assert.equal(loaded.completed.what_is_frost, true);
  assert.equal(loaded.bestScores.what_is_frost, 2);

  // Glossary search matches localized terms without altering thresholds.
  const floweringMatches = filterGlossary(content.glossary, "flowering", "en");
  assert.ok(floweringMatches.some((g) => g.id === "flowering"));
  const bootsMatches = filterGlossary(content.glossary, "swollen", "en");
  assert.ok(bootsMatches.some((g) => g.id === "boot"));

  // Confirm FrostPlan & Learn show the forecast honest note, Learn link only calls onOpenLesson,
  // and CropSetup '?' only opens the glossary modal without altering risk color.
  const frostPlanSrc = fs.readFileSync(
    path.join(HERE, "pages", "FrostPlan.jsx"),
    "utf8"
  );
  assert.match(frostPlanSrc, /t\.forecast_honest_note/);
  assert.match(frostPlanSrc, /getLessonIdForResult\(status\)\s*&&\s*onOpenLesson/);
  assert.match(
    frostPlanSrc,
    /onClick=\{\(\)\s*=>\s*onOpenLesson\(getLessonIdForResult\(status\)\)\}/
  );

  const cropSetupSrc = fs.readFileSync(
    path.join(HERE, "pages", "CropSetup.jsx"),
    "utf8"
  );
  assert.match(cropSetupSrc, /className="stage-help-btn"/);
  assert.match(cropSetupSrc, /onClick=\{\(\)\s*=>\s*setGlossaryTermId\(stage\.id\)\}/);
  assert.match(cropSetupSrc, /<GlossaryCardBody/);

  const learnSrc = fs.readFileSync(path.join(HERE, "pages", "Learn.jsx"), "utf8");
  assert.match(learnSrc, /t\.forecast_honest_note/);
  assert.match(learnSrc, /<GlossaryCardBody/);
});
