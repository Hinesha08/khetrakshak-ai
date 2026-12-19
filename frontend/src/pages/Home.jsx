import React, { useEffect, useState } from "react";
import { GUEST_PROFILE_ID } from "../profileStore";
import { IconArrowRight, IconCheck, IconHelp, IconPlus, IconUser } from "../components/Icons";

export default function Home({
  onCheckCrop,
  onOpenHelp,
  hasAnimatedTemp,
  onFinishTempAnim,
  activeProfileId,
  profiles = [],
  onSelectProfile,
  onOpenProfileSheet,
  t,
}) {
  const [heroTemp, setHeroTemp] = useState(() => {
    if (
      hasAnimatedTemp ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    ) {
      return -1;
    }
    return 6;
  });

  // Single load animation: count down once from 6° to -1°, then stop.
  useEffect(() => {
    if (
      hasAnimatedTemp ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    ) {
      setHeroTemp(-1);
      onFinishTempAnim?.();
      return undefined;
    }

    let current = 6;
    const timer = window.setInterval(() => {
      current -= 1;
      setHeroTemp(current);
      if (current <= -1) {
        window.clearInterval(timer);
        onFinishTempAnim?.();
      }
    }, 170);

    return () => window.clearInterval(timer);
  }, [hasAnimatedTemp, onFinishTempAnim]);

  return (
    <div className="page page-home">
      <section className="hero-night">
        {/* Decorative frost crystals at edges */}
        <svg className="frost-edge frost-edge--tl" viewBox="0 0 80 80" aria-hidden="true">
          <path d="M6 6L34 20M6 6L20 34M6 6L44 8M6 6L8 44" stroke="#E8F6FF" strokeWidth="1.4" opacity="0.35" strokeLinecap="round" />
          <path d="M22 14l4-6M14 22l-6 4M28 8l6 5M8 28l5 6" stroke="#7BD8FF" strokeWidth="1.2" opacity="0.4" strokeLinecap="round" />
        </svg>
        <svg className="frost-edge frost-edge--tr" viewBox="0 0 80 80" aria-hidden="true">
          <path d="M74 6L46 20M74 6L60 34M74 6L36 8M74 6L72 44" stroke="#E8F6FF" strokeWidth="1.4" opacity="0.35" strokeLinecap="round" />
          <path d="M58 14l-4-6M66 22l6 4M52 8l-6 5M72 28l-5 6" stroke="#7BD8FF" strokeWidth="1.2" opacity="0.4" strokeLinecap="round" />
        </svg>

        {/* Night sky + wheat field SVG */}
        <svg
          className="night-field-svg"
          viewBox="0 0 360 210"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Night wheat field illustration"
        >
          {/* Subtle stars */}
          <circle cx="48" cy="36" r="1.5" fill="#E8F6FF" opacity="0.8" />
          <circle cx="110" cy="22" r="1.2" fill="#E8F6FF" opacity="0.65" />
          <circle cx="185" cy="44" r="1.6" fill="#7BD8FF" opacity="0.7" />
          <circle cx="242" cy="26" r="1.3" fill="#E8F6FF" opacity="0.7" />
          <circle cx="318" cy="52" r="1.4" fill="#E8F6FF" opacity="0.6" />

          {/* Moon in Wheat Gold */}
          <path
            d="M288 28a20 20 0 1 0 22 28 16 16 0 1 1-22-28Z"
            fill="#E9B949"
            opacity="0.92"
          />

          {/* Rolling night field horizon */}
          <path
            d="M0 176Q90 156 180 172T360 168L360 220L0 220Z"
            fill="#0A142E"
          />
          <path
            d="M0 190Q110 176 220 190T360 184L360 220L0 220Z"
            fill="#071024"
          />

          {/* Swaying wheat stalks */}
          {[32, 66, 98, 134, 174, 214, 250, 286, 322].map((x, idx) => {
            const h = 44 + (idx % 3) * 10;
            const yTop = 194 - h;
            return (
              <g
                key={x}
                className="wheat-stalk"
                style={{ animationDelay: `${idx * 0.18}s` }}
              >
                <path
                  d={`M${x} 200Q${x + 4} ${200 - h * 0.5} ${x + 2} ${yTop}`}
                  stroke="#E9B949"
                  strokeWidth="1.8"
                  fill="none"
                  opacity="0.82"
                />
                <ellipse cx={x - 2} cy={yTop + 6} rx="3" ry="5.5" transform={`rotate(-18 ${x - 2} ${yTop + 6})`} fill="#E9B949" opacity="0.88" />
                <ellipse cx={x + 5} cy={yTop + 9} rx="3" ry="5.5" transform={`rotate(18 ${x + 5} ${yTop + 9})`} fill="#E9B949" opacity="0.88" />
                <ellipse cx={x + 2} cy={yTop + 1} rx="2.6" ry="5" fill="#E9B949" opacity="0.95" />
              </g>
            );
          })}
        </svg>

        <div className="hero-content">
          <div className="hero-temp-block">
            <span className="hero-temp-caption">{t.home_temp_caption}</span>
            <span className="hero-temp-num" aria-live="off">
              {heroTemp}°
            </span>
          </div>

          <h1 className="hero-title">{t.home_welcome}</h1>
          <p className="hero-pitch">{t.home_pitch}</p>

          <div className="hero-actions">
            <button
              type="button"
              className="btn btn--cyan btn--large"
              onClick={onCheckCrop}
            >
              <span>{t.home_check_crop}</span>
              <IconArrowRight size={22} />
            </button>

            <button
              type="button"
              className="btn btn--glass"
              onClick={onOpenHelp}
            >
              <IconHelp size={20} />
              <span>{t.home_help}</span>
            </button>
          </div>

          <p className="hero-trust">{t.home_how_short}</p>
        </div>
      </section>

      {/* First-screen guest & profile-on-this-device card */}
      <section className="glass-panel home-profile-card">
        <div className="home-profile-card__head">
          <IconUser size={18} />
          <h2 className="panel-title">{t.profile_bar_label}</h2>
        </div>

        <div className="home-profile-pills" role="list">
          <button
            type="button"
            role="listitem"
            className={`profile-pill ${
              activeProfileId === GUEST_PROFILE_ID ? "profile-pill--active" : ""
            }`}
            onClick={() => onSelectProfile?.(GUEST_PROFILE_ID)}
          >
            {activeProfileId === GUEST_PROFILE_ID && <IconCheck size={15} />}
            <span>{t.profile_continue_guest}</span>
          </button>

          {profiles.map((p, idx) => {
            const label = p.name ? p.name : `${t.profile_default_name} ${idx + 1}`;
            const isActive = activeProfileId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="listitem"
                className={`profile-pill ${isActive ? "profile-pill--active" : ""}`}
                onClick={() => onSelectProfile?.(p.id)}
              >
                {isActive && <IconCheck size={15} />}
                <span>{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            className="profile-pill profile-pill--create"
            onClick={onOpenProfileSheet}
          >
            <IconPlus size={15} />
            <span>{t.profile_create_btn}</span>
          </button>
        </div>

        <p className="profile-device-note">{t.profile_device_warning}</p>
      </section>
    </div>
  );
}
