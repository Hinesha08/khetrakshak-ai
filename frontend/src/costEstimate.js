/**
 * Pure prevention cost estimate helpers for KhetRakshak AI.
 *
 * This module has zero knowledge of risk colors and can never affect
 * the risk engine decision. It only calculates rough costs after a Red
 * or Yellow result is already decided.
 */

export const DEFAULT_COST_INPUTS = {
  acres: 1,
  irrigationPerAcre: 250,
  coverPerAcre: 900,
  smokePerAcre: 150,
  expectedLoss: "",
};

const COST_OPTION_IDS = ["irrigation", "cover", "smoke"];

/**
 * Only show the prevention cost box for Red and Yellow results.
 * Never show it for Green or Grey.
 */
export function shouldShowCostEstimate(status) {
  return status === "red" || status === "yellow";
}

function toSafeNonNegative(value) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    return 0;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

function toOptionalPositive(value) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Calculate rough total costs for three non-chemical frost protection options.
 * Does not accept or return any risk color or status.
 */
export function calculatePreventionCosts(inputs = {}) {
  const acres = toSafeNonNegative(
    inputs.acres !== undefined ? inputs.acres : DEFAULT_COST_INPUTS.acres
  );

  const unitRates = {
    irrigation: toSafeNonNegative(
      inputs.irrigationPerAcre !== undefined
        ? inputs.irrigationPerAcre
        : DEFAULT_COST_INPUTS.irrigationPerAcre
    ),
    cover: toSafeNonNegative(
      inputs.coverPerAcre !== undefined
        ? inputs.coverPerAcre
        : DEFAULT_COST_INPUTS.coverPerAcre
    ),
    smoke: toSafeNonNegative(
      inputs.smokePerAcre !== undefined
        ? inputs.smokePerAcre
        : DEFAULT_COST_INPUTS.smokePerAcre
    ),
  };

  const options = COST_OPTION_IDS.map((id) => {
    const perAcre = unitRates[id];
    const total = Math.round(perAcre * acres * 100) / 100;
    return {
      id,
      perAcre,
      acres,
      total,
    };
  });

  return {
    acres,
    options,
    expectedLoss: toOptionalPositive(inputs.expectedLoss),
  };
}
