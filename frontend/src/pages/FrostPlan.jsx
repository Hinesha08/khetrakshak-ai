import React from "react";
import DemoSheet from "../components/DemoSheet";
import {
  FrostedWindowIcon,
  IconAlert,
  IconPin,
  IconRefresh,
  IconSprout,
} from "../components/Icons";
import NightDial from "../components/NightDial";
import RiskBadge from "../components/RiskBadge";
import WhyBox from "../components/WhyBox";

export default function FrostPlan({
  result,
  demoKey,
  onSelectDemoSample,
  onRetry,
  t,
}) {
  const status = result?.status || "grey";
  const isGrey = status === "grey";

  const verdictByStatus = {
    red: t.verdict_red,
    yellow: t.verdict_yellow,
    green: t.verdict_green,
    grey: t.verdict_grey,
  };

  return (
    <div className="page page-plan">
      <div className="demo-bar" role="note">
        <span className="demo-strip">{t.demo_banner}</span>
        <DemoSheet
          demoKey={demoKey}
          onSelectDemoSample={onSelectDemoSample}
          t={t}
        />
      </div>

      {/* Night-sky context header */}
      <header className="glass-panel plan-header">
        <div className="plan-header__meta">
          <span className="plan-meta-pill">
            <IconSprout size={16} />
            <span>
              {result?.crop_name || "—"}
              {result?.stage_name ? ` • ${result.stage_name}` : ""}
            </span>
          </span>
          {result?.district_name && (
            <span className="plan-meta-pill">
              <IconPin size={16} />
              <span>{result.district_name}</span>
            </span>
          )}
        </div>
      </header>

      <RiskBadge status={status} t={t} />

      {isGrey ? (
        <section className="glass-panel grey-panel">
          <div className="grey-panel__art">
            <FrostedWindowIcon size={68} />
          </div>
          <h2 className="grey-panel__title">{t.risk_grey_title}</h2>
          <p className="grey-panel__label">{t.grey_missing_label}</p>
          <p className="grey-panel__msg">
            {result?.missing_data_message || t.risk_grey_sub}
          </p>
          <button
            type="button"
            className="btn btn--cyan btn--large"
            onClick={onRetry}
          >
            <IconRefresh size={20} />
            <span>{t.grey_retry}</span>
          </button>
        </section>
      ) : (
        <>
          <NightDial
            readings={result.hourly_readings || []}
            dangerHours={result.danger_hours || []}
            thresholdC={result.threshold_c}
            minTempC={result.min_temp_c}
            verdictLabel={verdictByStatus[status] || t.verdict_green}
            status={status}
            t={t}
          />

          {/* Light frost panels below for sunlight readability */}
          <section className="light-frost-panel advice-panel">
            <div className="advice-panel__head">
              <IconSprout size={20} />
              <h3 className="light-panel__title">{t.advice_heading}</h3>
            </div>
            <p className="advice-panel__placeholder">{t.advice_placeholder}</p>
            <p className="advice-panel__note">{t.advice_placeholder_note}</p>
          </section>

          <WhyBox result={result} t={t} />
        </>
      )}

      <section className="light-frost-panel notice-panel">
        <div className="notice-panel__row">
          <IconAlert size={18} />
          <p>{result?.forecast_note || t.area_note}</p>
        </div>
        <p className="notice-panel__disclaimer">
          {result?.disclaimer || t.disclaimer}
        </p>
      </section>

      <button
        type="button"
        className="btn btn--glass btn--full"
        onClick={onRetry}
      >
        <IconRefresh size={18} />
        <span>{t.change_setup}</span>
      </button>
    </div>
  );
}
