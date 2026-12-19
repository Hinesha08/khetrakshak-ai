import React, { useState } from "react";
import { DISTRICTS } from "../config";
import { filterCropsForSetup } from "../cropSearch";
import { TRANSLATIONS } from "../i18n";
import pathshalaData from "../data/pathshala_content.json";
import GlossaryCardBody from "../components/GlossaryCardBody";
import {
  CropIcon,
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconHelp,
  IconLock,
  IconPin,
  IconSprout,
  StageGrowthStrip,
} from "../components/Icons";

function getCropStages(crop) {
  return crop?.stages || crop?.parts || [];
}

export default function CropSetup({
  thresholdsData,
  mode,
  language = "en",
  cropsFallbackNotice,
  selection,
  onChangeSelection,
  onSubmit,
  onPreviewGrey,
  t,
}) {
  const [step, setStep] = useState(0); // 0 = Location, 1 = Crop, 2 = Stage
  const [gpsStatus, setGpsStatus] = useState("idle");
  const [glossaryTermId, setGlossaryTermId] = useState(null);
  const [cropQuery, setCropQuery] = useState("");
  const [showLockedCrops, setShowLockedCrops] = useState(false);

  const glossaryEntry = glossaryTermId
    ? (pathshalaData.glossary || []).find((g) => g.id === glossaryTermId) || null
    : null;

  const {
    activeCrops: filteredActiveCrops,
    lockedCrops: filteredLockedCrops,
    hasQuery,
    noMatch,
  } = filterCropsForSetup(thresholdsData, cropQuery, TRANSLATIONS);

  const { activeCrops: allEnabledCrops } = filterCropsForSetup(
    thresholdsData,
    "",
    TRANSLATIONS
  );
  const selectedCrop = allEnabledCrops.find((c) => c.id === selection.cropId);
  const stages = getCropStages(selectedCrop);
  const unlockedStages = stages.filter((s) => !s.needs_expert_review);
  const needsStage = stages.length > 0;
  const activeStageIndex = Math.max(
    0,
    unlockedStages.findIndex((s) => s.id === selection.stageId)
  );

  const stepsMeta = [
    { id: "location", label: t.step_location },
    { id: "crop", label: t.step_crop },
    { id: "stage", label: t.step_stage },
  ];

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus("error");
      return;
    }
    setGpsStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus("ready");
        onChangeSelection({
          ...selection,
          districtId: "",
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          locationLabel: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
        });
        setStep(1);
      },
      () => {
        setGpsStatus("error");
      },
      { timeout: 8000 }
    );
  };

  const handlePickDistrict = (district) => {
    setGpsStatus("idle");
    onChangeSelection({
      ...selection,
      districtId: district.id,
      latitude: district.lat,
      longitude: district.lon,
      locationLabel: t[district.nameKey],
    });
    setStep(1);
  };

  const handlePickCrop = (crop) => {
    const cropStages = getCropStages(crop);
    const selectableStages = cropStages.filter((s) => !s.needs_expert_review);
    const preferred =
      selectableStages.find(
        (s) => s.id === "flowering" || s.id === "bloom" || s.id === "new_flush"
      ) || selectableStages[0];
    const nextStage = preferred ? preferred.id : "";
    const nextSelection = {
      ...selection,
      cropId: crop.id,
      stageId: nextStage,
    };
    onChangeSelection(nextSelection);

    if (cropStages.length === 0) {
      // Crops without stages (Potato, Sugarcane) skip step 3 straight to the Frost Plan.
      onSubmit(nextSelection);
    } else {
      setStep(2);
    }
  };

  return (
    <div className="page page-setup">
      <div className="setup-header">
        <h1 className="page-title">{t.setup_title}</h1>
        <p className="panel-sub">{t.setup_subtitle}</p>
        {mode === "live" && cropsFallbackNotice && (
          <p className="fallback-notice">{t.crops_fallback_notice}</p>
        )}
      </div>

      {/* 3-step progress indicator */}
      <div className="step-progress" role="tablist" aria-label={t.setup_title}>
        {stepsMeta.map((item, idx) => {
          const isCurrent = step === idx;
          const isDone = idx < step;
          const isDisabled = idx === 2 && !needsStage;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              disabled={isDisabled}
              className={`step-pill ${isCurrent ? "step-pill--active" : ""} ${
                isDone ? "step-pill--done" : ""
              }`}
              onClick={() => !isDisabled && setStep(idx)}
            >
              <span className="step-pill__num">{idx + 1}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sliding 3-step track */}
      <div className="step-viewport">
        <div
          className="step-track"
          style={{ transform: `translateX(-${step * 100}%)` }}
        >
          {/* Step 1: Location */}
          <section className="step-slide" aria-hidden={step !== 0}>
            <div className="glass-panel">
              <h2 className="panel-title">{t.setup_location_label}</h2>

              <button
                type="button"
                className="btn btn--cyan btn--full"
                onClick={handleUseLocation}
                disabled={gpsStatus === "loading"}
              >
                <IconPin
                  size={20}
                  className={gpsStatus === "loading" ? "" : "pin-pulse"}
                />
                <span>
                  {gpsStatus === "loading"
                    ? t.setup_gps_loading
                    : t.setup_use_gps}
                </span>
              </button>

              {gpsStatus === "ready" && (
                <p className="status-hint status-hint--ok">
                  {t.setup_gps_ready}: {selection.locationLabel}
                </p>
              )}
              {gpsStatus === "error" && (
                <p className="status-hint status-hint--warn">
                  {t.setup_gps_error}
                </p>
              )}

              <div className="district-grid">
                {DISTRICTS.map((district) => {
                  const selected = selection.districtId === district.id;
                  return (
                    <button
                      key={district.id}
                      type="button"
                      className={`district-tile ${
                        selected ? "district-tile--active" : ""
                      }`}
                      onClick={() => handlePickDistrict(district)}
                    >
                      <span className="district-tile__name">
                        {t[district.nameKey]}
                      </span>
                      <span className="district-tile__state">
                        {t[district.stateKey]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="step-nav">
                <button
                  type="button"
                  className="btn btn--glass btn--full"
                  onClick={() => setStep(1)}
                >
                  <span>{t.step_next}</span>
                  <IconArrowRight size={20} />
                </button>
              </div>
            </div>
          </section>

          {/* Step 2: Crop */}
          <section className="step-slide" aria-hidden={step !== 1}>
            <div className="glass-panel">
              <h2 className="panel-title">{t.setup_crop_label}</h2>

              <div className="crop-search-box">
                <label className="field-label" htmlFor="setup-crop-search">
                  {t.setup_crop_search_label}
                </label>
                <div className="crop-search-row">
                  <input
                    id="setup-crop-search"
                    type="search"
                    className="glossary-search-input crop-search-input"
                    placeholder={t.setup_crop_search_placeholder}
                    value={cropQuery}
                    onChange={(e) => setCropQuery(e.target.value)}
                  />
                  {hasQuery && (
                    <button
                      type="button"
                      className="btn-inline"
                      onClick={() => setCropQuery("")}
                    >
                      {t.setup_crop_search_clear}
                    </button>
                  )}
                </div>
              </div>

              {noMatch ? (
                <div className="crop-no-match" role="status">
                  <IconAlert size={18} />
                  <span>{t.setup_crop_not_found}</span>
                </div>
              ) : (
                <>
                  {filteredActiveCrops.length > 0 && (
                    <div className="crop-tiles">
                      {filteredActiveCrops.map((crop) => {
                        const active = selection.cropId === crop.id;
                        const cropStages = getCropStages(crop);
                        const unlockedCount = cropStages.filter(
                          (s) => !s.needs_expert_review
                        ).length;
                        const cropLabel =
                          t.crop_names?.[crop.id] || crop.name || crop.name_en;
                        return (
                          <button
                            key={crop.id}
                            type="button"
                            className={`crop-tile ${
                              active ? "crop-tile--active" : ""
                            }`}
                            onClick={() => handlePickCrop(crop)}
                          >
                            <CropIcon cropId={crop.id} size={36} />
                            <div className="crop-tile__text">
                              <span className="crop-tile__name">{cropLabel}</span>
                              <span className="crop-tile__hint">
                                {cropStages.length > 0
                                  ? `${unlockedCount} ${t.stages_word}`
                                  : t.setup_no_stage_needed}
                              </span>
                            </div>
                            <span className="confidence-badge">
                              {crop.confidence}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {filteredLockedCrops.length > 0 && (
                    <div className="locked-section">
                      <div className="locked-section__head">
                        <div className="locked-section__title">
                          <IconLock size={16} />
                          <span>
                            {t.setup_coming_soon_group} (
                            {filteredLockedCrops.length})
                          </span>
                        </div>
                        {!hasQuery && (
                          <button
                            type="button"
                            className="btn-inline locked-toggle-btn"
                            aria-expanded={showLockedCrops}
                            onClick={() => setShowLockedCrops((prev) => !prev)}
                          >
                            {showLockedCrops
                              ? t.setup_coming_hide
                              : t.setup_coming_show_all}
                          </button>
                        )}
                      </div>

                      {(hasQuery || showLockedCrops) && (
                        <>
                          <div className="locked-chips">
                            {filteredLockedCrops.map((crop) => (
                              <button
                                key={crop.id}
                                type="button"
                                className="locked-chip"
                                disabled
                              >
                                <IconLock size={14} />
                                <span className="locked-chip__name">
                                  {t.crop_names?.[crop.id] ||
                                    crop.name ||
                                    crop.name_en ||
                                    crop.id}
                                </span>
                                <span className="locked-chip__note">
                                  {t.setup_coming_locked_msg}
                                </span>
                              </button>
                            ))}
                          </div>
                          <p className="panel-sub">{t.setup_coming_soon_note}</p>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="step-nav step-nav--split">
                <button
                  type="button"
                  className="btn btn--glass"
                  onClick={() => setStep(0)}
                >
                  <IconArrowLeft size={18} />
                  <span>{t.step_back}</span>
                </button>
                {needsStage && (
                  <button
                    type="button"
                    className="btn btn--cyan"
                    onClick={() => setStep(2)}
                  >
                    <span>{t.step_next}</span>
                    <IconArrowRight size={18} />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Step 3: Stage */}
          <section className="step-slide" aria-hidden={step !== 2}>
            <div className="glass-panel">
              <h2 className="panel-title">{t.setup_stage_label}</h2>
              <p className="panel-sub">{t.setup_stage_hint}</p>

              {needsStage ? (
                <>
                  <StageGrowthStrip
                    stageIndex={activeStageIndex}
                    totalStages={unlockedStages.length}
                  />
                  <div className="stage-scroll" role="radiogroup" aria-label={t.setup_stage_label}>
                    {stages.map((stage) => {
                      const active = selection.stageId === stage.id;
                      const isLocked = Boolean(stage.needs_expert_review);
                      const stageLabel =
                        t.stage_names?.[stage.id] ||
                        stage.label ||
                        stage.label_en;

                      if (isLocked) {
                        return (
                          <div key={stage.id} className="stage-chip-wrap">
                            <button
                              type="button"
                              disabled
                              className="stage-chip stage-chip--locked"
                            >
                              <IconLock size={14} />
                              <span>{stageLabel}</span>
                              <span className="stage-chip__lock-note">
                                {t.setup_needs_expert_review}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="stage-help-btn"
                              aria-label={`${t.glossary_term_help}: ${stageLabel}`}
                              onClick={() => setGlossaryTermId(stage.id)}
                            >
                              ?
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div key={stage.id} className="stage-chip-wrap">
                          <button
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`stage-chip ${
                              active ? "stage-chip--active" : ""
                            }`}
                            onClick={() =>
                              onChangeSelection({
                                ...selection,
                                stageId: stage.id,
                              })
                            }
                          >
                            {stageLabel}
                          </button>
                          <button
                            type="button"
                            className="stage-help-btn"
                            aria-label={`${t.glossary_term_help}: ${stageLabel}`}
                            onClick={() => setGlossaryTermId(stage.id)}
                          >
                            ?
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="info-banner">
                  <IconSprout size={20} />
                  <span>{t.setup_no_stage_needed}</span>
                </div>
              )}

              <div className="step-nav step-nav--col">
                <button
                  type="button"
                  className="btn btn--cyan btn--large"
                  onClick={() => onSubmit(selection)}
                >
                  <span>{t.setup_submit}</span>
                  <IconArrowRight size={20} />
                </button>

                <div className="step-nav--split">
                  <button
                    type="button"
                    className="btn btn--glass"
                    onClick={() => setStep(1)}
                  >
                    <IconArrowLeft size={18} />
                    <span>{t.step_back}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--glass"
                    onClick={onPreviewGrey}
                  >
                    <IconAlert size={18} />
                    <span>{t.setup_demo_missing}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {glossaryEntry && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setGlossaryTermId(null)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={glossaryEntry.term?.[language] || glossaryEntry.term?.en}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bottom-sheet__handle" />
            <div className="bottom-sheet__head">
              <div>
                <h3 className="panel-title">
                  {glossaryEntry.term?.[language] || glossaryEntry.term?.en}
                </h3>
                <GlossaryCardBody
                  entry={glossaryEntry}
                  language={language}
                  t={t}
                />
              </div>
              <button
                type="button"
                className="btn-inline"
                onClick={() => setGlossaryTermId(null)}
              >
                {t.demo_close}
              </button>
            </div>
            {glossaryEntry.sources?.[0] && (
              <p className="glossary-modal-src">
                <a
                  href={glossaryEntry.sources[0].url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {glossaryEntry.sources[0].name}
                </a>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
