import React, { useState } from "react";
import { IconSliders } from "./Icons";

const DEMO_OPTIONS = [
  { key: "red", colorKey: "color_red", labelKey: "verdict_red" },
  { key: "yellow", colorKey: "color_yellow", labelKey: "verdict_yellow" },
  { key: "green", colorKey: "color_green", labelKey: "verdict_green" },
  { key: "grey", colorKey: "color_grey", labelKey: "verdict_grey" },
];

export default function DemoSheet({ demoKey, onSelectDemoSample, t }) {
  const [open, setOpen] = useState(false);

  const currentOpt =
    DEMO_OPTIONS.find((opt) => opt.key === demoKey) || DEMO_OPTIONS[0];

  return (
    <>
      <button
        type="button"
        className={`demo-fab demo-fab--${currentOpt.key}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <IconSliders size={16} />
        <span>
          {t.demo_chip_prefix}: {t[currentOpt.colorKey]}
        </span>
      </button>

      {open && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t.demo_sheet_title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bottom-sheet__handle" />
            <div className="bottom-sheet__head">
              <div>
                <h3 className="panel-title">{t.demo_sheet_title}</h3>
                <p className="panel-sub">{t.demo_sheet_sub}</p>
              </div>
              <button
                type="button"
                className="btn-inline"
                onClick={() => setOpen(false)}
              >
                {t.demo_close}
              </button>
            </div>

            <div className="demo-sheet-options">
              {DEMO_OPTIONS.map((opt) => {
                const active = opt.key === demoKey;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`demo-option demo-option--${opt.key} ${
                      active ? "demo-option--active" : ""
                    }`}
                    onClick={() => {
                      onSelectDemoSample(opt.key);
                      setOpen(false);
                    }}
                  >
                    <span className={`dot dot--${opt.key}`} />
                    <span className="demo-option__name">{t[opt.colorKey]}</span>
                    <span className="demo-option__desc">{t[opt.labelKey]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
