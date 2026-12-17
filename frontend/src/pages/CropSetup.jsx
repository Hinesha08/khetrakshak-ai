import React, { useState } from "react";
import { DISTRICTS } from "../config";
import {
  IconAlert,
  IconArrowRight,
  IconPin,
  IconSprout,
} from "../components/Icons";

const ENABLED_CROP_IDS = new Set(["wheat", "apple", "potato"]);

export default function CropSetup({
  thresholdsData,
  selection,
  onChangeSelection,
  onSubmit,
  onPreviewGrey,
  t,
}) {
  const [gpsStatus, setGpsStatus] = useState("idle"); // idle | loading | ready | error

  const allCrops = thresholdsData.crops || [];
  const enabledCrops = allCrops.filter((c) => ENABLED_CROP_IDS.has(c.id));
  const disabledCrops = [
    ...allCrops.filter((c) => !ENABLED_CROP_IDS.has(c.id)),
    ...(thresholdsData.coming_soon || []),
  ];

  const selectedCrop = enabledCrops.find((c) => c.id === selection.cropId);
  const needsStage = Boolean(selectedCrop && selectedCrop.stages);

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
      },
      () => {
        setGpsStatus("error");
      },
      { timeout: 8000 }
    );
  };

  const handleDistrictChange = (e) => {
    const id = e.target.value;
    const found = DISTRICTS.find((d) => d.id === id);
    setGpsStatus("idle");
    onChangeSelection({
      ...selection,
      districtId: id,
      latitude: found ? found.lat : null,
      longitude: found ? found.lon : null,
      locationLabel: found ? t[found.nameKey] : "",
    });
  };

  const handleCropChange = (e) => {
    const nextCropId = e.target.value;
    const nextCrop = enabledCrops.find((c) => c.id === nextCropId);
    const firstStage =
      nextCrop && nextCrop.stages && nextCrop.stages.length > 0
        ? nextCrop.stages[0].id
        : "";
    onChangeSelection({
      ...selection,
      cropId: nextCropId,
      stageId: firstStage,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(selection);
  };

  return (
    <div className="page page-setup">
      <h1 className="page-title">{t.setup_title}</h1>
      <p className="muted-text">{t.setup_subtitle}</p>

      <form className="setup-form" onSubmit={handleSubmit}>
        <div className="card form-group">
          <label className="field-label" htmlFor="district-select">
            {t.setup_location_label}
          </label>
          <select
            id="district-select"
            className="select-input"
            value={selection.districtId}
            onChange={handleDistrictChange}
          >
            <option value="">{t.setup_district_placeholder}</option>
            {DISTRICTS.map((district) => (
              <option key={district.id} value={district.id}>
                {t[district.nameKey]} ({district.lat}, {district.lon})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={handleUseLocation}
            disabled={gpsStatus === "loading"}
          >
            <IconPin size={20} />
            <span>
              {gpsStatus === "loading" ? t.setup_gps_loading : t.setup_use_gps}
            </span>
          </button>

          {gpsStatus === "ready" && (
            <p className="field-hint field-hint--ok">
              {t.setup_gps_ready}: {selection.locationLabel}
            </p>
          )}
          {gpsStatus === "error" && (
            <p className="field-hint field-hint--warn">{t.setup_gps_error}</p>
          )}
        </div>

        <div className="card form-group">
          <label className="field-label" htmlFor="crop-select">
            {t.setup_crop_label}
          </label>
          <select
            id="crop-select"
            className="select-input"
            value={selection.cropId}
            onChange={handleCropChange}
          >
            <option value="">{t.setup_crop_placeholder}</option>
            {enabledCrops.map((crop) => (
              <option key={crop.id} value={crop.id}>
                {crop.name_en || crop.name} ({crop.confidence})
              </option>
            ))}
            <optgroup label={t.setup_coming_soon_group}>
              {disabledCrops.map((crop) => (
                <option key={crop.id} value={crop.id} disabled>
                  {crop.name_en || crop.name || crop.id}
                  {crop.confidence ? ` (${crop.confidence})` : ""} — {t.status_soon}
                </option>
              ))}
            </optgroup>
          </select>
          <p className="field-hint">{t.setup_coming_soon_note}</p>
        </div>

        {needsStage && (
          <div className="card form-group">
            <label className="field-label" htmlFor="stage-select">
              {t.setup_stage_label}
            </label>
            <select
              id="stage-select"
              className="select-input"
              value={selection.stageId}
              onChange={(e) =>
                onChangeSelection({ ...selection, stageId: e.target.value })
              }
            >
              <option value="">{t.setup_stage_placeholder}</option>
              {selectedCrop.stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.label_en}
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedCrop && !needsStage && (
          <div className="card info-strip">
            <IconSprout size={20} />
            <span>{t.setup_no_stage_needed}</span>
          </div>
        )}

        <button type="submit" className="btn btn--primary btn--large">
          <IconArrowRight size={22} />
          <span>{t.setup_submit}</span>
        </button>

        <button
          type="button"
          className="btn btn--ghost"
          onClick={onPreviewGrey}
        >
          <IconAlert size={18} />
          <span>{t.setup_demo_missing}</span>
        </button>
      </form>
    </div>
  );
}
