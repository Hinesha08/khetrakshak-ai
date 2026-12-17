import React from "react";

function formatShortTime(isoString) {
  if (!isoString) return "—";
  const match = String(isoString).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : String(isoString);
}

export default function WhyBox({ result, t }) {
  const cropStageText = result.stage_name
    ? `${result.crop_name} — ${result.stage_name}`
    : result.crop_name || "—";

  const dangerText =
    result.danger_hours && result.danger_hours.length > 0
      ? result.danger_hours
          .map((h) => {
            const hhmm = String(h.time).match(/T(\d{2}:\d{2})/)?.[1] || h.time;
            return `${hhmm} (${h.temp_c}°C)`;
          })
          .join(", ")
      : t.why_none;

  return (
    <section className="light-frost-panel why-box">
      <h3 className="light-panel__title">{t.why_title}</h3>

      {result.reasons && result.reasons.length > 0 && (
        <ul className="why-reasons">
          {result.reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      )}

      <dl className="why-grid">
        <div>
          <dt>{t.why_min_temp}</dt>
          <dd>
            {typeof result.min_temp_c === "number"
              ? `${result.min_temp_c}°C`
              : "—"}
          </dd>
        </div>
        <div>
          <dt>{t.why_danger_hours}</dt>
          <dd>{dangerText}</dd>
        </div>
        <div>
          <dt>{t.why_crop_stage}</dt>
          <dd>{cropStageText}</dd>
        </div>
        <div>
          <dt>{t.why_threshold}</dt>
          <dd>
            {typeof result.threshold_c === "number"
              ? `${result.threshold_c}°C`
              : "—"}
          </dd>
        </div>
        <div>
          <dt>{t.why_source}</dt>
          <dd>{result.forecast_source || "Open-Meteo"}</dd>
        </div>
        <div>
          <dt>{t.why_updated}</dt>
          <dd>{formatShortTime(result.forecast_fetched_at)}</dd>
        </div>
      </dl>

      {result.sources && result.sources.length > 0 && (
        <div className="why-sources">
          <div className="why-sources__label">{t.why_sources_links}:</div>
          <ul>
            {result.sources.map((src) => (
              <li key={src.url}>
                <a href={src.url} target="_blank" rel="noreferrer">
                  {src.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
