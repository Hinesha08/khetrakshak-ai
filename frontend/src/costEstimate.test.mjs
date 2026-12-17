import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_COST_INPUTS,
  calculatePreventionCosts,
  shouldShowCostEstimate,
} from "./costEstimate.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("calculatePreventionCosts multiplies per-acre rate by acres accurately", () => {
  const result = calculatePreventionCosts({
    acres: 2.5,
    irrigationPerAcre: 300,
    coverPerAcre: 1000,
    smokePerAcre: 120,
  });

  assert.equal(result.acres, 2.5);
  assert.deepEqual(
    result.options.map((o) => ({ id: o.id, total: o.total })),
    [
      { id: "irrigation", total: 750 },
      { id: "cover", total: 2500 },
      { id: "smoke", total: 300 },
    ]
  );
  // Expected loss is never invented when the farmer leaves it blank.
  assert.equal(result.expectedLoss, null);
});

test("calculatePreventionCosts keeps farmer-supplied expected loss and clamps bad inputs", () => {
  const withLoss = calculatePreventionCosts({
    acres: -3,
    irrigationPerAcre: 200,
    coverPerAcre: "abc",
    smokePerAcre: 100,
    expectedLoss: 15000,
  });

  assert.equal(withLoss.acres, 0);
  assert.equal(withLoss.options[0].total, 0);
  assert.equal(withLoss.options[1].perAcre, 0);
  assert.equal(withLoss.expectedLoss, 15000);
});

test("cost function neither accepts nor returns any risk color or status", () => {
  const result = calculatePreventionCosts({
    ...DEFAULT_COST_INPUTS,
    status: "green",
    color: "green",
  });

  assert.equal("status" in result, false);
  assert.equal("color" in result, false);
  assert.equal(DEFAULT_COST_INPUTS.expectedLoss, "");
});

test("shouldShowCostEstimate is true only for red and yellow, never green or grey", () => {
  assert.equal(shouldShowCostEstimate("red"), true);
  assert.equal(shouldShowCostEstimate("yellow"), true);
  assert.equal(shouldShowCostEstimate("green"), false);
  assert.equal(shouldShowCostEstimate("grey"), false);
  assert.equal(shouldShowCostEstimate(null), false);

  // Confirm FrostPlan.jsx gates CostEstimateBox on shouldShowCostEstimate(status).
  const frostPlanSource = fs.readFileSync(
    path.join(HERE, "pages", "FrostPlan.jsx"),
    "utf8"
  );
  assert.match(frostPlanSource, /shouldShowCostEstimate\(status\)\s*&&\s*<CostEstimateBox/);
});
