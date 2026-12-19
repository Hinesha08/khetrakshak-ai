import React, { useEffect, useState } from "react";
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconBook,
  IconCheck,
  IconHome,
  IconRefresh,
  IconSprout,
} from "../components/Icons";
import pathshalaData from "../data/pathshala_content.json";
import GlossaryCardBody from "../components/GlossaryCardBody";
import { filterGlossary } from "../pathshalaStore";
import {
  GUEST_PROFILE_ID,
  loadProgressForProfile,
  saveQuizProgressForProfile,
} from "../profileStore";

export default function Learn({
  language = "en",
  profileId = GUEST_PROFILE_ID,
  initialLessonId = null,
  onClearInitialLesson,
  onBackHome,
  t,
}) {
  const [tab, setTab] = useState("lessons"); // "lessons" | "glossary"
  const [activeLessonId, setActiveLessonId] = useState(initialLessonId);
  const [glossaryQuery, setGlossaryQuery] = useState("");
  const [progress, setProgress] = useState(() =>
    loadProgressForProfile(profileId)
  );

  // Quiz state for the currently opened lesson
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setProgress(loadProgressForProfile(profileId));
    setAnswers({});
    setSubmitted(false);
  }, [profileId]);

  useEffect(() => {
    if (initialLessonId) {
      setTab("lessons");
      setActiveLessonId(initialLessonId);
      setAnswers({});
      setSubmitted(false);
    }
  }, [initialLessonId]);

  const lessons = pathshalaData.lessons || [];
  const glossary = pathshalaData.glossary || [];
  const activeLesson = lessons.find((l) => l.id === activeLessonId) || null;
  const filteredGlossary = filterGlossary(glossary, glossaryQuery, language);

  const openLesson = (id) => {
    setActiveLessonId(id);
    setAnswers({});
    setSubmitted(false);
  };

  const closeLesson = () => {
    setActiveLessonId(null);
    setAnswers({});
    setSubmitted(false);
    onClearInitialLesson?.();
  };

  const handleSelectOption = (qIdx, optIdx) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleSubmitQuiz = () => {
    if (!activeLesson) return;
    const quiz = activeLesson.quiz || [];
    const score = quiz.reduce(
      (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
      0
    );
    const updated = saveQuizProgressForProfile(
      profileId,
      activeLesson.id,
      score,
      quiz.length
    );
    setProgress({ completed: updated.completed, bestScores: updated.bestScores });
    setSubmitted(true);
  };

  const handleRetryQuiz = () => {
    setAnswers({});
    setSubmitted(false);
  };

  const openGlossaryTerm = (termLabel) => {
    setActiveLessonId(null);
    setAnswers({});
    setSubmitted(false);
    setTab("glossary");
    setGlossaryQuery(termLabel || "");
    onClearInitialLesson?.();
  };

  if (activeLesson) {
    const title = activeLesson.title?.[language] || activeLesson.title?.en;
    const points = activeLesson.points?.[language] || activeLesson.points?.en || [];
    const doTonight =
      activeLesson.do_tonight?.[language] || activeLesson.do_tonight?.en;
    const remember =
      activeLesson.remember?.[language] || activeLesson.remember?.en;
    const relatedTerms = (activeLesson.related_glossary_ids || [])
      .map((gid) => glossary.find((g) => g.id === gid))
      .filter(Boolean);
    const quiz = activeLesson.quiz || [];
    const allAnswered = quiz.every((_, idx) => answers[idx] !== undefined);
    const currentScore = quiz.reduce(
      (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
      0
    );

    return (
      <div className="page page-learn">
        <div className="forecast-honest-banner" role="note">
          <IconAlert size={18} />
          <p>{t.forecast_honest_note}</p>
        </div>

        <button
          type="button"
          className="btn btn--glass"
          onClick={closeLesson}
        >
          <IconArrowLeft size={18} />
          <span>{t.learn_back_lessons}</span>
        </button>

        <article className="glass-panel lesson-detail">
          <div className="lesson-detail__top">
            <h1 className="page-title">{title}</h1>
            {activeLesson.reviewed_by_expert === false && (
              <span className="review-pill">{t.learn_unreviewed_tag}</span>
            )}
          </div>

          <ul className="lesson-points">
            {points.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>

          <div className="lesson-callout lesson-callout--action">
            <strong>{t.learn_do_tonight}: </strong>
            <span>{doTonight}</span>
          </div>

          <div className="lesson-callout lesson-callout--remember">
            <strong>{t.learn_remember}: </strong>
            <span>{remember}</span>
          </div>

          {relatedTerms.length > 0 && (
            <div className="lesson-glossary-box">
              <div className="lesson-sources__label">{t.lesson_related_glossary}:</div>
              <div className="lesson-glossary-links">
                {relatedTerms.map((termObj) => {
                  const label = termObj.term?.[language] || termObj.term?.en;
                  return (
                    <button
                      key={termObj.id}
                      type="button"
                      className="lesson-glossary-chip"
                      onClick={() => openGlossaryTerm(label)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeLesson.sources && activeLesson.sources.length > 0 && (
            <div className="lesson-sources">
              <div className="lesson-sources__label">{t.why_sources_links}:</div>
              <ul>
                {activeLesson.sources.map((src) => (
                  <li key={src.url}>
                    <a href={src.url} target="_blank" rel="noreferrer">
                      {src.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        {/* 3-Question Quiz */}
        <section className="light-frost-panel quiz-panel">
          <h2 className="light-panel__title">{t.quiz_heading}</h2>

          <div className="quiz-questions">
            {quiz.map((q, qIdx) => {
              const qText = q.question?.[language] || q.question?.en;
              const opts = q.options?.[language] || q.options?.en || [];
              const expText = q.explanation?.[language] || q.explanation?.en;
              const chosen = answers[qIdx];

              return (
                <div key={qIdx} className="quiz-item">
                  <p className="quiz-item__q">
                    {qIdx + 1}. {qText}
                  </p>
                  <div className="quiz-options">
                    {opts.map((optLabel, oIdx) => {
                      const isChosen = chosen === oIdx;
                      const isCorrect = q.correctIndex === oIdx;
                      let stateClass = "";
                      if (submitted) {
                        if (isCorrect) stateClass = "quiz-opt--correct";
                        else if (isChosen) stateClass = "quiz-opt--wrong";
                      } else if (isChosen) {
                        stateClass = "quiz-opt--selected";
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          className={`quiz-opt ${stateClass}`}
                          aria-pressed={isChosen}
                          onClick={() => handleSelectOption(qIdx, oIdx)}
                        >
                          <span>{optLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <p className="quiz-explanation">{expText}</p>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted ? (
            <button
              type="button"
              className="btn btn--cyan btn--large"
              disabled={!allAnswered}
              onClick={handleSubmitQuiz}
            >
              <span>{t.quiz_submit}</span>
              <IconArrowRight size={20} />
            </button>
          ) : (
            <div className="quiz-result">
              <div className="quiz-score">
                <IconCheck size={22} />
                <span>
                  {t.quiz_score_label}: {currentScore} / {quiz.length}
                </span>
              </div>
              <button
                type="button"
                className="btn btn--glass-dark"
                onClick={handleRetryQuiz}
              >
                <IconRefresh size={18} />
                <span>{t.quiz_retry}</span>
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  const completedCount = lessons.filter((l) => progress.completed[l.id]).length;

  return (
    <div className="page page-learn">
      <div className="forecast-honest-banner" role="note">
        <IconAlert size={18} />
        <p>{t.forecast_honest_note}</p>
      </div>

      <div className="page-head-row">
        <IconBook size={24} />
        <h1 className="page-title">{t.learn_title}</h1>
      </div>

      <p className="panel-sub">
        {t.learn_progress_summary}: {completedCount} / {lessons.length}
      </p>

      {/* Lessons / Glossary Switch */}
      <div className="pathshala-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "lessons"}
          className={`step-pill ${tab === "lessons" ? "step-pill--active" : ""}`}
          onClick={() => setTab("lessons")}
        >
          <IconBook size={18} />
          <span>{t.learn_tab_lessons}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "glossary"}
          className={`step-pill ${tab === "glossary" ? "step-pill--active" : ""}`}
          onClick={() => setTab("glossary")}
        >
          <IconSprout size={18} />
          <span>{t.learn_tab_glossary}</span>
        </button>
      </div>

      {tab === "lessons" ? (
        <div className="lesson-list">
          {lessons.map((lesson, idx) => {
            const done = Boolean(progress.completed[lesson.id]);
            const best = progress.bestScores[lesson.id];
            const totalQ = (lesson.quiz || []).length;
            const title = lesson.title?.[language] || lesson.title?.en;

            return (
              <button
                key={lesson.id}
                type="button"
                className="glass-panel lesson-card"
                onClick={() => openLesson(lesson.id)}
              >
                <div className="lesson-card__num">{idx + 1}</div>
                <div className="lesson-card__body">
                  <span className="lesson-card__title">{title}</span>
                  <span className="lesson-card__meta">
                    {done
                      ? `${t.quiz_best_score}: ${best}/${totalQ}`
                      : t.learn_tap_to_read}
                  </span>
                </div>
                {done ? (
                  <span className="lesson-done-pill">
                    <IconCheck size={16} />
                  </span>
                ) : (
                  <IconArrowRight size={20} />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <section className="glass-panel glossary-panel">
          <label className="field-label" htmlFor="glossary-search">
            {t.glossary_search_label}
          </label>
          <input
            id="glossary-search"
            type="search"
            className="glossary-search-input"
            placeholder={t.glossary_search_placeholder}
            value={glossaryQuery}
            onChange={(e) => setGlossaryQuery(e.target.value)}
          />

          {filteredGlossary.length === 0 ? (
            <p className="panel-sub">{t.glossary_no_results}</p>
          ) : (
            <div className="glossary-list">
              {filteredGlossary.map((entry) => {
                const termText = entry.term?.[language] || entry.term?.en;
                const src = entry.sources?.[0];
                return (
                  <article key={entry.id} className="light-frost-panel glossary-card">
                    <h3 className="light-panel__title">{termText}</h3>
                    <GlossaryCardBody entry={entry} language={language} t={t} />
                    {src && (
                      <a
                        className="glossary-card__src"
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {src.name}
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <button
        type="button"
        className="btn btn--glass btn--full"
        onClick={onBackHome}
      >
        <IconHome size={18} />
        <span>{t.back_home}</span>
      </button>
    </div>
  );
}
