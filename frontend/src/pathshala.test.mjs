import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  filterGlossary,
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
    for (const lang of LANGS) {
      assert.ok(entry.term?.[lang]?.trim(), `${entry.id} missing term.${lang}`);
      assert.ok(
        entry.definition?.[lang]?.trim(),
        `${entry.id} missing definition.${lang}`
      );
    }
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
      allStrings.push(entry.term[lang], entry.definition[lang]);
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

test("Learn link, glossary '?' help, and Pathshala store never change or decide risk color", () => {
  // getLessonIdForResult only maps a status to a lesson ID (never returns or mutates a status).
  assert.equal(getLessonIdForResult("red"), "tonight_actions");
  assert.equal(getLessonIdForResult("yellow"), "reading_colors");
  assert.equal(getLessonIdForResult("green"), null);
  assert.equal(getLessonIdForResult("grey"), null);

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

  // Confirm FrostPlan Learn link only calls onOpenLesson and CropSetup '?' only opens glossary modal.
  const frostPlanSrc = fs.readFileSync(
    path.join(HERE, "pages", "FrostPlan.jsx"),
    "utf8"
  );
  assert.match(frostPlanSrc, /getLessonIdForResult\(status\)\s*&&\s*onOpenLesson/);
  assert.match(frostPlanSrc, /onClick=\{\(\)\s*=>\s*onOpenLesson\(getLessonIdForResult\(status\)\)\}/);

  const cropSetupSrc = fs.readFileSync(
    path.join(HERE, "pages", "CropSetup.jsx"),
    "utf8"
  );
  assert.match(cropSetupSrc, /className="stage-help-btn"/);
  assert.match(cropSetupSrc, /onClick=\{\(\)\s*=>\s*setGlossaryTermId\(stage\.id\)\}/);
});
