import React, { useState } from "react";
import {
  DEFAULT_COST_INPUTS,
  calculatePreventionCosts,
} from "../costEstimate";

const INPUT_FIELD_FOR_OPTION = {
  irrigation: "irrigationPerAcre",
  cover: "coverPerAcre",
  smoke: "smokePerAcre",
};

export default function CostEstimateBox({ t }) {
  const [inputs, setInputs] = useState(DEFAULT_COST_INPUTS);

  const summary = calculatePreventionCosts(inputs);

  const handleFieldChange = (field) => (e) => {
    setInputs((prev) => ({
      ...prev,
      [field]: e.target.value,
    }));
  };

  const optionLabels = {
    irrigation: t.cost_opt_irrigation,
    cover: t.cost_opt_cover,
    smoke: t.cost_opt_smoke,
  };

  return (
    <section className="light-frost-panel cost-panel" aria-labelledby="cost-title">
      <div className="cost-panel__head">
        <h3 id="cost-title" className="light-panel__title">
          {t.cost_title}
        </h3>
        <p className="cost-panel__banner">{t.cost_rough_banner}</p>
      </div>

      <div className="cost-inputs-row">
        <label className="cost-field" htmlFor="cost-acres">
          <span className="cost-field__label">{t.cost_acres_label}</span>
          <input
            id="cost-acres"
            type="number"
            min="0"
            step="0.5"
            className="cost-input"
            value={inputs.acres}
            onChange={handleFieldChange("acres")}
          />
          <span className="cost-example-tag">{t.cost_example_tag}</span>
        </label>

        <label className="cost-field" htmlFor="cost-expected-loss">
          <span className="cost-field__label">{t.cost_loss_input_label}</span>
          <input
            id="cost-expected-loss"
            type="number"
            min="0"
            step="100"
            className="cost-input"
            placeholder={t.cost_loss_placeholder}
            value={inputs.expectedLoss}
            onChange={handleFieldChange("expectedLoss")}
          />
        </label>
      </div>

      <div className="cost-options">
        {summary.options.map((opt) => {
          const inputKey = INPUT_FIELD_FOR_OPTION[opt.id];
          const inputId = `cost-rate-${opt.id}`;
          return (
            <div key={opt.id} className="cost-option-card">
              <div className="cost-option-card__top">
                <span className="cost-option-card__name">
                  {optionLabels[opt.id]}
                </span>
                <span className="cost-option-card__total">
                  ₹{opt.total.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="cost-option-card__edit">
                <label className="cost-rate-label" htmlFor={inputId}>
                  <span>{t.cost_per_acre_label}</span>
                  <span className="cost-example-tag">{t.cost_example_tag}</span>
                </label>
                <input
                  id={inputId}
                  type="number"
                  min="0"
                  step="50"
                  className="cost-input cost-input--rate"
                  value={inputs[inputKey]}
                  onChange={handleFieldChange(inputKey)}
                />
              </div>

              <p className="cost-option-card__assumption">
                {t.cost_assumption_prefix}: ₹{opt.perAcre} {t.cost_per_acre_unit} ×{" "}
                {opt.acres} {t.cost_acres_unit} ({t.cost_formula_words})
              </p>
            </div>
          );
        })}
      </div>

      {summary.expectedLoss !== null && (
        <div className="cost-loss-banner" role="note">
          <span>{t.cost_loss_no_action}: </span>
          <strong>₹{summary.expectedLoss.toLocaleString("en-IN")}</strong>
        </div>
      )}
    </section>
  );
}
