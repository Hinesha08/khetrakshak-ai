import assert from "node:assert/strict";
import test from "node:test";
import { ApiRequestError, fetchFrostPlan } from "./api.js";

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
