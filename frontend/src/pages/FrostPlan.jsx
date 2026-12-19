import React from "react";
import CostEstimateBox from "../components/CostEstimateBox";
import DemoSheet from "../components/DemoSheet";
import {
  FrostedWindowIcon,
  IconAlert,
  IconBook,
  IconPin,
  IconRefresh,
  IconSprout,
} from "../components/Icons";
import NightDial from "../components/NightDial";
import RiskBadge from "../components/RiskBadge";
import WhyBox from "../components/WhyBox";
import { shouldShowCostEstimate } from "../costEstimate";
import { getLessonIdForResult } from "../pathshalaStore";

export default function FrostPlan({
  mode,
  language = "en",
  isLoading,
  serverError,
  result,
  demoKey,
  onSelectDemoSample,
  onRetryRequest,
  onRetrySetup,
  onSwitchToDemo,
  onOpenLesson,
  canSaveFavourite = false,
  isFavourite = false,
  onToggleFavourite,
  favouriteLimitReached = false,
  t,
}) {
  if (isLoading) {
    return (
      <div className="page page-plan">
        <div className="demo-bar" role="note">
          <span className="demo-strip">{t.mode_live_badge}</span>
        </div>

        <div className="forecast-honest-banner" role="note">
          <IconAlert size={18} />
          <p>{t.forecast_honest_note}</p>
        </div>

        <section className="glass-panel loading-panel" aria-live="polite">
          <div className="loading-orb" aria-hidden="true" />
          <h2 className="panel-title">{t.loading_title}</h2>
          <p className="panel-sub">{t.loading_sub}</p>
        </section>
      </div>
    );
  }

  if (mode === "live" && serverError) {
    const reasonKey = `server_error_reason_${serverError}`;
    const missingDetail = t[reasonKey] || t.server_error_reason_unreachable;

    return (
      <div className="page page-plan">
        <div className="demo-bar" role="note">
          <span className="demo-strip">{t.mode_live_badge}</span>
        </div>

        <div className="forecast-honest-banner" role="note">
          <IconAlert size={18} />
          <p>{t.forecast_honest_note}</p>
        </div>

        <RiskBadge status="grey" t={t} />

        <section className="glass-panel grey-panel">
          <div className="grey-panel__art">
            <FrostedWindowIcon size={68} />
          </div>
          <h2 className="grey-panel__title">{t.server_error_title}</h2>
          <p className="grey-panel__label">{t.grey_missing_label}</p>
          <p className="grey-panel__msg">{missingDetail}</p>
          <p className="panel-sub">{t.server_error_msg}</p>

          <button
            type="button"
            className="btn btn--cyan btn--large"
            onClick={onRetryRequest}
          >
            <IconRefresh size={20} />
            <span>{t.retry_check}</span>
          </button>

          <button
            type="button"
            className="btn btn--glass btn--full"
            onClick={onSwitchToDemo}
          >
            <span>{t.switch_to_demo}</span>
          </button>
        </section>
      </div>
    );
  }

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
        <span className="demo-strip">
          {mode === "demo" ? t.demo_banner : t.mode_live_badge}
        </span>
        {mode === "demo" && (
          <DemoSheet
            demoKey={demoKey}
            onSelectDemoSample={onSelectDemoSample}
            t={t}
          />
        )}
      </div>

      <div className="forecast-honest-banner" role="note">
        <IconAlert size={18} />
        <p>{t.forecast_honest_note}</p>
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
        {canSaveFavourite && onToggleFavourite && (
          <div className="plan-fav-row">
            <button
              type="button"
              className="btn-inline"
              onClick={onToggleFavourite}
            >
              {isFavourite ? t.profile_remove_favourite : t.profile_save_favourite}
            </button>
            {favouriteLimitReached && (
              <span className="status-hint status-hint--warn" role="status">
                {t.profile_favourite_limit}
              </span>
            )}
          </div>
        )}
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
            onClick={onRetrySetup}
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
              <h3 className="light-panel__title">{t.explanation_heading}</h3>
              <span
                className={`explanation-badge ${
                  mode === "demo"
                    ? "explanation-badge--sample"
                    : result.explanation?.ai
                    ? "explanation-badge--ai"
                    : "explanation-badge--std"
                }`}
              >
                {mode === "demo"
                  ? t.explanation_label_sample
                  : result.explanation?.ai
                  ? t.explanation_label_ai
                  : t.explanation_label_standard}
              </span>
            </div>

            {isLoading ? (
              <p className="advice-panel__note">{t.explanation_loading}</p>
            ) : (
              <p className="advice-panel__text">
                {mode === "demo"
                  ? (language === "hi" && result.explanation?.text_hi) ||
                    (language === "mr" && result.explanation?.text_mr) ||
                    result.explanation?.text ||
                    t.advice_placeholder
                  : result.explanation?.text || t.advice_placeholder}
              </p>
            )}
          </section>

          <WhyBox result={result} t={t} />

          {shouldShowCostEstimate(status) && <CostEstimateBox t={t} />}

          {getLessonIdForResult(status) && onOpenLesson && (
            <button
              type="button"
              className="btn btn--glass btn--full"
              onClick={() => onOpenLesson(getLessonIdForResult(status))}
            >
              <IconBook size={18} />
              <span>{t.learn_more_action}</span>
            </button>
          )}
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
        onClick={onRetrySetup}
      >
        <IconRefresh size={18} />
        <span>{t.change_setup}</span>
      </button>
    </div>
  );
}
