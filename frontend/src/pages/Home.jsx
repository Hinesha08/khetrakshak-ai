import React from "react";
import {
  IconHelp,
  IconSprout,
  IconThermometer,
} from "../components/Icons";

export default function Home({ onCheckCrop, onOpenHelp, t }) {
  return (
    <div className="page page-home">
      <div className="home-card">
        <div className="home-card__emblem">
          <IconSprout size={36} />
        </div>
        <h1 className="home-card__title">{t.home_welcome}</h1>
        <p className="home-card__pitch">{t.home_pitch}</p>

        <div className="home-actions">
          <button
            type="button"
            className="btn btn--primary btn--large"
            onClick={onCheckCrop}
          >
            <IconThermometer size={22} />
            <span>{t.home_check_crop}</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary btn--large"
            onClick={onOpenHelp}
          >
            <IconHelp size={22} />
            <span>{t.home_help}</span>
          </button>
        </div>

        <p className="home-trust-line">{t.home_how_short}</p>
      </div>
    </div>
  );
}
