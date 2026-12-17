import React from "react";
import { IconHome, IconHelp } from "../components/Icons";

const ENABLED_CROP_IDS = new Set(["wheat", "apple", "potato"]);

export default function About({ thresholdsData, onBackHome, t }) {
  const crops = thresholdsData.crops || [];

  return (
    <div className="page page-about">
      <div className="about-header">
        <IconHelp size={26} />
        <h1 className="page-title">{t.about_title}</h1>
      </div>

      <section className="card">
        <h2 className="card__title">{t.about_how_title}</h2>
        <p className="body-text">{t.about_how_body}</p>
      </section>

      <section className="card card--earth">
        <h2 className="card__title">{t.about_ref_title}</h2>
        <p className="body-text">{t.about_ref_body}</p>
      </section>

      <section className="card">
        <h2 className="card__title">{t.about_table_title}</h2>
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
                const active = ENABLED_CROP_IDS.has(crop.id);
                return (
                  <tr key={crop.id}>
                    <td>{crop.name_en || crop.name}</td>
                    <td>
                      <span className="conf-pill">{crop.confidence}</span>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          active ? "status-pill--active" : "status-pill--soon"
                        }`}
                      >
                        {active ? t.status_active : t.status_soon}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="muted-text">{t.disclaimer}</p>

      <button
        type="button"
        className="btn btn--secondary btn--full"
        onClick={onBackHome}
      >
        <IconHome size={20} />
        <span>{t.back_home}</span>
      </button>
    </div>
  );
}
