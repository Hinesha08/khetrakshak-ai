import React from "react";
import { IconHelp, IconHome } from "../components/Icons";

const ENABLED_CROP_IDS = new Set(["wheat", "apple", "potato", "citrus", "sugarcane"]);

export default function About({ thresholdsData, onBackHome, t }) {
  const crops = thresholdsData.crops || [];

  return (
    <div className="page page-about">
      <div className="page-head-row">
        <IconHelp size={24} />
        <h1 className="page-title">{t.about_title}</h1>
      </div>

      <section className="glass-panel">
        <h2 className="panel-title">{t.about_how_title}</h2>
        <p className="panel-body">{t.about_how_body}</p>
      </section>

      <section className="light-frost-panel">
        <h2 className="light-panel__title">{t.about_ref_title}</h2>
        <p className="light-panel__body">{t.about_ref_body}</p>
      </section>

      <section className="light-frost-panel">
        <h2 className="light-panel__title">{t.about_table_title}</h2>
        <div className="table-wrap">
          <table className="crop-table">
            <thead>
              <tr>
                <th>{t.about_col_crop}</th>
                <th>{t.about_col_confidence}</th>
                <th>{t.about_col_status}</th>
              </tr>
            </thead>
            <tbody>
              {crops.map((crop) => {
                const active =
                  crop.id !== "mango" &&
                  (typeof crop.enabled === "boolean"
                    ? crop.enabled
                    : ENABLED_CROP_IDS.has(crop.id));
                return (
                  <tr key={crop.id}>
                    <td>
                      {t.crop_names?.[crop.id] || crop.name || crop.name_en}
                    </td>
                    <td>
                      <span className="conf-pill">{crop.confidence}</span>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          active ? "status-pill--active" : "status-pill--soon"
                        }`}
                      >
                        {active ? t.status_active : t.setup_coming_locked_msg}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="disclaimer-footer">{t.disclaimer}</p>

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
