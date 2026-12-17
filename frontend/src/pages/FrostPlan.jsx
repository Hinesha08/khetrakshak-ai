import React from "react";
import RiskBadge from "../components/RiskBadge";
import TemperatureChart from "../components/TemperatureChart";
import WhyBox from "../components/WhyBox";
import {
  IconAlert,
  IconRefresh,
  IconSprout,
} from "../components/Icons";

const DEMO_KEYS = ["red", "yellow", "green", "grey"];

export default function FrostPlan({
  result,
  demoKey,
  onSelectDemoSample,
  onRetry,
  t,
}) {
  const isGrey = !result || result.status === "grey";

  return (
    <div className="page page-plan">
      <div className="demo-banner" role="note">
        <div className="demo-banner__top">
          <span className="demo-pill">{t.demo_banner}</span>
          <span className="demo-banner__label">{t.demo_switch_label}</span>
        </div>
        <div className="demo-switcher">
          {DEMO_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`demo-chip demo-chip--${key} ${
                demoKey === key ? "demo-chip--active" : ""
              }`}
              onClick={() => onSelectDemoSample(key)}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <RiskBadge status={isGrey ? "grey" : result.status} t={t} />

      {isGrey ? (
        <div className="card grey-box">
          <p className="grey-box__label">{t.grey_missing_label}</p>
          <p className="grey-box__message">
            {result?.missing_data_message || t.risk_grey_sub}
          </p>
          <button
            type="button"
            className="btn btn--primary btn--large"
            onClick={onRetry}
          >
            <IconRefresh size={20} />
            <span>{t.grey_retry}</span>
          </button>
        </div>
      ) : (
        <>
          <TemperatureChart
            readings={result.hourly_readings || []}
            dangerHours={result.danger_hours || []}
            thresholdC={result.threshold_c}
            t={t}
          />

          <section className="card advice-box">
            <div className="advice-box__header">
              <IconSprout size={20} />
              <h3 className="card__title">{t.advice_heading}</h3>
            </div>
            <p className="advice-box__placeholder">{t.advice_placeholder}</p>
            <p className="muted-text">{t.advice_placeholder_note}</p>
          </section>

          <WhyBox result={result} t={t} />
        </>
      )}

      <div className="card notice-box">
        <div className="notice-box__row">
          <IconAlert size={18} />
          <p>{result?.forecast_note || t.area_note}</p>
        </div>
        <p className="notice-box__disclaimer">
          {result?.disclaimer || t.disclaimer}
        </p>
      </div>

      <button type="button" className="btn btn--secondary btn--full" onClick={onRetry}>
        <IconRefresh size={20} />
        <span>{t.change_setup}</span>
      </button>
    </div>
  );
}
