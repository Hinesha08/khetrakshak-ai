import React, { useEffect, useState } from "react";
import { DISTRICTS } from "../config";
import { filterCropsForSetup } from "../cropSearch";
import {
  GEOCODE_DEBOUNCE_MS,
  buildPlaceSelection,
  loadLastChosenPlace,
  saveLastChosenPlace,
  searchPlaces,
} from "../geocode";
import { TRANSLATIONS } from "../i18n";
import { applySavedFieldToSelection } from "../profileStore";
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
  recentFields = [],
  favouriteFields = [],
  onToggleFavourite,
  t,
}) {
  const [step, setStep] = useState(0); // 0 = Location, 1 = Crop, 2 = Stage
  const [gpsStatus, setGpsStatus] = useState("idle");
  const [glossaryTermId, setGlossaryTermId] = useState(null);
  const [cropQuery, setCropQuery] = useState("");
  const [showLockedCrops, setShowLockedCrops] = useState(false);
  const [savedNotice, setSavedNotice] = useState(null); // null | "prefilled" | "unavailable"
  const [favLimitMsg, setFavLimitMsg] = useState(false);

  // Live-only area/village/town geocoding search
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeStatus, setPlaceStatus] = useState("idle"); // "idle" | "loading" | "results" | "empty" | "error" | "timeout"
  const [placeResults, setPlaceResults] = useState([]);
  const [lastChosenPlace, setLastChosenPlace] = useState(() =>
    loadLastChosenPlace()
  );

  useEffect(() => {
    if (mode !== "live") {
      setPlaceResults([]);
      setPlaceStatus("idle");
      return;
    }

    const trimmed = placeQuery.trim();
    if (trimmed.length < 2) {
      setPlaceResults([]);
      setPlaceStatus("idle");
      return;
    }

    const controller = new AbortController();
    const debounceTimer = window.setTimeout(async () => {
      setPlaceStatus("loading");
      try {
        const items = await searchPlaces({
          query: trimmed,
          language,
          mode,
          signal: controller.signal,
        });
        setPlaceResults(items);
        setPlaceStatus(items.length > 0 ? "results" : "empty");
      } catch (err) {
        if (err?.name === "AbortError") {
          return;
        }
        setPlaceResults([]);
        setPlaceStatus(err?.code === "timeout" ? "timeout" : "error");
      }
    }, GEOCODE_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(debounceTimer);
      controller.abort();
    };
  }, [placeQuery, language, mode]);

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

  const handlePickSearchedPlace = (place) => {
    setGpsStatus("idle");
    const saved = saveLastChosenPlace(place);
    if (saved) setLastChosenPlace(saved);
    onChangeSelection(buildPlaceSelection(place, selection));
    setPlaceResults([]);
    setPlaceStatus("idle");
    setPlaceQuery("");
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
    setSavedNotice(null);

    if (cropStages.length === 0) {
      // Crops without stages (Potato, Sugarcane) skip step 3 straight to the Frost Plan.
      onSubmit(nextSelection);
    } else {
      setStep(2);
    }
  };

  const handleSelectSavedField = (savedField) => {
    const res = applySavedFieldToSelection(savedField, thresholdsData);
    onChangeSelection(res.selection);
    setFavLimitMsg(false);
    if (!res.ok) {
      setSavedNotice("unavailable");
      setStep(1);
      return;
    }
    setSavedNotice("prefilled");
    const chosenCrop = allEnabledCrops.find((c) => c.id === res.selection.cropId);
    const hasStages = chosenCrop && getCropStages(chosenCrop).length > 0;
    setStep(hasStages ? 2 : 1);
  };

  const isSelectionSavedFav = favouriteFields.some(
    (f) =>
      f.cropId === selection.cropId &&
      (f.stageId || "") === (selection.stageId || "") &&
      Math.abs(Number(f.latitude) - Number(selection.latitude)) < 0.001 &&
      Math.abs(Number(f.longitude) - Number(selection.longitude)) < 0.001
  );

  const handleClickToggleFav = () => {
    if (!onToggleFavourite) return;
    const res = onToggleFavourite(selection);
    setFavLimitMsg(Boolean(res && !res.ok && res.reason === "limit_reached"));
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

              {(favouriteFields.length > 0 || recentFields.length > 0) && (
                <div className="saved-fields-box">
                  {favouriteFields.length > 0 && (
                    <div className="saved-fields-group">
                      <span className="saved-fields-label">
                        {t.profile_saved_favourites}
                      </span>
                      <div className="saved-fields-chips" role="list">
                        {favouriteFields.map((field) => {
                          const cropTitle =
                            t.crop_names?.[field.cropId] || field.cropId;
                          const stageTitle = field.stageId
                            ? ` • ${t.stage_names?.[field.stageId] || field.stageId}`
                            : "";
                          return (
                            <button
                              key={`fav-${field.id}`}
                              type="button"
                              role="listitem"
                              className="saved-field-chip saved-field-chip--fav"
                              onClick={() => handleSelectSavedField(field)}
                            >
                              {field.locationLabel} • {cropTitle}
                              {stageTitle}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {recentFields.length > 0 && (
                    <div className="saved-fields-group">
                      <span className="saved-fields-label">
                        {t.profile_recent_fields}
                      </span>
                      <div className="saved-fields-chips" role="list">
                        {recentFields.map((field) => {
                          const cropTitle =
                            t.crop_names?.[field.cropId] || field.cropId;
                          const stageTitle = field.stageId
                            ? ` • ${t.stage_names?.[field.stageId] || field.stageId}`
                            : "";
                          return (
                            <button
                              key={`rec-${field.id}`}
                              type="button"
                              role="listitem"
                              className="saved-field-chip"
                              onClick={() => handleSelectSavedField(field)}
                            >
                              {field.locationLabel} • {cropTitle}
                              {stageTitle}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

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

              {mode === "live" && (
                <div className="place-search-box">
                  <label className="field-label" htmlFor="setup-place-search">
                    {t.setup_place_search_label}
                  </label>
                  <div className="crop-search-row">
                    <input
                      id="setup-place-search"
                      type="search"
                      className="glossary-search-input crop-search-input"
                      placeholder={t.setup_place_search_placeholder}
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                    />
                    {placeQuery.length > 0 && (
                      <button
                        type="button"
                        className="btn-inline"
                        onClick={() => {
                          setPlaceQuery("");
                          setPlaceResults([]);
                          setPlaceStatus("idle");
                        }}
                      >
                        {t.setup_crop_search_clear}
                      </button>
                    )}
                  </div>

                  {placeStatus === "loading" && (
                    <p className="status-hint status-hint--ok" aria-live="polite">
                      {t.setup_place_searching}
                    </p>
                  )}

                  {placeStatus === "results" && placeResults.length > 0 && (
                    <div className="place-results-wrap">
                      <p className="place-results__hint">
                        {t.setup_place_pick_prompt}
                      </p>
                      <div className="place-results-list" role="list">
                        {placeResults.map((place) => {
                          const meta = [place.districtOrAdmin, place.state]
                            .filter(Boolean)
                            .join(", ");
                          return (
                            <button
                              key={place.id}
                              type="button"
                              role="listitem"
                              className="place-result-item"
                              onClick={() => handlePickSearchedPlace(place)}
                            >
                              <span className="place-result-item__name">
                                {place.name}
                              </span>
                              {meta && (
                                <span className="place-result-item__meta">
                                  {meta}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {placeStatus === "empty" && (
                    <p className="status-hint status-hint--warn" role="status">
                      {t.setup_place_no_results}
                    </p>
                  )}

                  {(placeStatus === "error" || placeStatus === "timeout") && (
                    <p className="status-hint status-hint--warn" role="status">
                      {placeStatus === "timeout"
                        ? t.setup_place_timeout
                        : t.setup_place_error}
                    </p>
                  )}

                  {!selection.districtId && selection.locationLabel && (
                    <p className="status-hint status-hint--ok">
                      {t.setup_place_selected}: {selection.locationLabel}
                    </p>
                  )}

                  {lastChosenPlace && placeStatus === "idle" && (
                    <button
                      type="button"
                      className="place-recent-btn"
                      onClick={() => handlePickSearchedPlace(lastChosenPlace)}
                    >
                      <IconPin size={14} />
                      <span>
                        {t.setup_place_recent}: {lastChosenPlace.name}
                        {lastChosenPlace.state
                          ? `, ${lastChosenPlace.state}`
                          : ""}
                      </span>
                    </button>
                  )}
                </div>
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

              {savedNotice === "unavailable" && (
                <p className="status-hint status-hint--warn" role="status">
                  {t.setup_saved_crop_unavailable}
                </p>
              )}
              {savedNotice === "prefilled" && (
                <p className="status-hint status-hint--ok" role="status">
                  {t.profile_prefilled_notice}
                </p>
              )}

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
                {savedNotice === "prefilled" && (
                  <p className="status-hint status-hint--ok" role="status">
                    {t.profile_prefilled_notice}
                  </p>
                )}

                {selection.cropId && selection.latitude !== null && (
                  <div className="fav-save-wrap">
                    <button
                      type="button"
                      className="btn btn--glass btn--full"
                      onClick={handleClickToggleFav}
                    >
                      <span>
                        {isSelectionSavedFav
                          ? t.profile_remove_favourite
                          : t.profile_save_favourite}
                      </span>
                    </button>
                    {favLimitMsg && (
                      <p className="status-hint status-hint--warn" role="status">
                        {t.profile_favourite_limit}
                      </p>
                    )}
                  </div>
                )}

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
