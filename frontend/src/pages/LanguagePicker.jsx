import React from "react";
import { LANGUAGES } from "../i18n";
import { IconArrowRight, IconGlobe, IconSprout } from "../components/Icons";

export default function LanguagePicker({ currentLang, onSelectLanguage, t }) {
  return (
    <div className="page page-language">
      <div className="hero-badge">
        <IconSprout size={32} />
      </div>
      <h1 className="page-title">{t.app_name}</h1>
      <p className="page-subtitle">{t.lang_title}</p>
      <p className="muted-text">{t.lang_subtitle}</p>

      <div className="lang-options" role="group" aria-label={t.lang_title}>
        {LANGUAGES.map((lang) => {
          const active = lang.code === currentLang;
          return (
            <button
              key={lang.code}
              type="button"
              className={`btn btn--choice ${active ? "btn--choice-active" : ""}`}
              onClick={() => onSelectLanguage(lang.code)}
            >
              <span className="btn__icon">
                <IconGlobe size={22} />
              </span>
              <span className="lang-choice__label">{lang.label}</span>
              <span className="btn__trail">
                <IconArrowRight size={20} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
