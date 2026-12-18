import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ApiRequestError, fetchFrostPlan, loadCropsOrFallback } from "./api.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Provide minimal browser globals for api.js when executed under Node.
if (typeof globalThis.window === "undefined") {
  globalThis.window = globalThis;
}

const SAMPLE_ARGS = {
  crop: "wheat",
  stage: "flowering",
  latitude: 31.1,
  longitude: 77.17,
  language: "en",
};

test("fetchFrostPlan passes through valid engine status", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ status: "red", min_temp_c: -2.0 }),
  });
  try {
    const res = await fetchFrostPlan(SAMPLE_ARGS);
    assert.equal(res.status, "red");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchFrostPlan throws 'unreachable' when server cannot be reached", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  try {
    await assert.rejects(
      () => fetchFrostPlan(SAMPLE_ARGS),
      (err) => err instanceof ApiRequestError && err.code === "unreachable"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchFrostPlan throws 'timeout' when request aborts on timeout", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    const abortErr = new Error("The operation was aborted.");
    abortErr.name = "AbortError";
    throw abortErr;
  };
  try {
    await assert.rejects(
      () => fetchFrostPlan(SAMPLE_ARGS),
      (err) => err instanceof ApiRequestError && err.code === "timeout"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchFrostPlan throws 'http' on server error or invalid missing status", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 502 });
  try {
    await assert.rejects(
      () => fetchFrostPlan(SAMPLE_ARGS),
      (err) => err instanceof ApiRequestError && err.code === "http"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ min_temp_c: 5.0 }), // missing status
  });
  try {
    await assert.rejects(
      () => fetchFrostPlan(SAMPLE_ARGS),
      (err) => err instanceof ApiRequestError && err.code === "http"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loadCropsOrFallback uses bundled crop list silently without showing offline banner", async () => {
  const bundled = { crops: [{ id: "wheat" }], coming_soon: [] };
  const failingFetch = async () => {
    throw new ApiRequestError("http", "Server returned HTTP 404");
  };

  const res = await loadCropsOrFallback(bundled, failingFetch);
  assert.deepEqual(res.catalog, bundled);
  assert.equal(res.showOfflineBanner, false);

  // Confirm App.jsx only sets cropsFallbackNotice=true when a Live frost_plan request fails.
  const appSrc = fs.readFileSync(path.join(HERE, "App.jsx"), "utf8");
  assert.match(appSrc, /loadCropsOrFallback\(thresholdsData\)/);
  assert.match(
    appSrc,
    /catch\s*\(err\)\s*\{\s*setCropsFallbackNotice\(true\);\s*setServerError/
  );
});
