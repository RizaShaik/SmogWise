import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealthApi } from "../../src/services/apiClient";

function stubErrorResponse(payload: unknown, status = 502): void {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: vi.fn().mockResolvedValue(payload),
    })
  );
}

describe("API client error responses", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("preserves a valid error envelope", async () => {
    stubErrorResponse({
      error: {
        code: "UPSTREAM_ERROR",
        message: "The service is unavailable.",
        details: ["Try again later."],
      },
    });

    await expect(fetchHealthApi()).rejects.toMatchObject({
      statusCode: 502,
      code: "UPSTREAM_ERROR",
      message: "The service is unavailable.",
      details: ["Try again later."],
    });
  });

  it("uses HTTP fallbacks when the error envelope is missing", async () => {
    stubErrorResponse({ message: "Unexpected response body." }, 503);

    await expect(fetchHealthApi()).rejects.toMatchObject({
      statusCode: 503,
      code: "HTTP_ERROR",
      message: "Request failed with HTTP 503.",
      details: undefined,
    });
  });

  it("falls back for malformed code and message fields while retaining valid details", async () => {
    stubErrorResponse({
      error: {
        code: 502,
        message: { text: "Not a string" },
        details: ["Check the upstream service."],
      },
    });

    await expect(fetchHealthApi()).rejects.toMatchObject({
      statusCode: 502,
      code: "HTTP_ERROR",
      message: "Request failed with HTTP 502.",
      details: ["Check the upstream service."],
    });
  });

  it("omits details when the details field is not an array of strings", async () => {
    stubErrorResponse({
      error: {
        code: "INVALID_QUERY",
        message: "Invalid query.",
        details: ["Query is too short.", 2],
      },
    });

    await expect(fetchHealthApi()).rejects.toMatchObject({
      statusCode: 502,
      code: "INVALID_QUERY",
      message: "Invalid query.",
      details: undefined,
    });
  });
});
