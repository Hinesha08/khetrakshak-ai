import React from "react";
import localThresholdsData from "../data/crop_thresholds.json";
import { getGlossaryDangerInfo } from "../pathshalaStore";

export default function GlossaryCardBody({ entry, language = "en", t }) {
  if (!entry) return null;

  const whatItMeans =
    entry.what_it_means?.[language] || entry.what_it_means?.en;
  const whatYouSee =
    entry.what_you_see?.[language] || entry.what_you_see?.en;
  const whyColdMatters =
    entry.why_cold_matters?.[language] || entry.why_cold_matters?.en;
  const localWord = entry.local_name?.[language] || entry.local_name?.hi || "";
  const dangerInfo = getGlossaryDangerInfo(entry.id, localThresholdsData, t);

  return (
    <div className="glossary-details">
      {localWord && (
        <p className="glossary-detail-line glossary-detail-line--local">
          <strong>{t.glossary_local_name}: </strong>
          <span>{localWord}</span>
        </p>
      )}

      {whatItMeans && (
        <p className="glossary-detail-line">
          <strong>{t.glossary_what_it_means}: </strong>
          <span>{whatItMeans}</span>
        </p>
      )}

      {whatYouSee && (
        <p className="glossary-detail-line">
          <strong>{t.glossary_what_you_see}: </strong>
          <span>{whatYouSee}</span>
        </p>
      )}

      {whyColdMatters && (
        <p className="glossary-detail-line">
          <strong>{t.glossary_why_cold_matters}: </strong>
          <span>{whyColdMatters}</span>
        </p>
      )}

      {dangerInfo && (
        <div className="glossary-danger-box">
          <span className="glossary-danger-box__label">
            {t.glossary_danger_label}
          </span>
          <strong className="glossary-danger-box__val">{dangerInfo}</strong>
        </div>
      )}

      {entry.source_region === "non-India" && (
        <p className="glossary-region-note">{t.glossary_non_india_tag}</p>
      )}
    </div>
  );
}
