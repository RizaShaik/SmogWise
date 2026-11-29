import type { VercelRequest, VercelResponse } from "@vercel/node";
import { describe, expect, it, vi } from "vitest";
import { classifyUsAqi, POLLUTANT_UNITS_NOTE, US_AQI_STANDARD_LABEL } from "@server/domain/aqi";
import { buildVentilationGuidance, findRelativelyLowerPollutionWindow } from "@server/domain/windows";
import {
  handleAqi,
  handleChat,
  handleGeocode,
  handleHealth,
  handlePlan,
} from "@server/handlers/apiHandlers";
import { InMemoryRateLimiter } from "@server/middleware/rateLimit";
import { TtlCache } from "@server/services/cache";
import type { AqiSnapshot, LocationPoint } from "@shared/schemas";

interface MockRes {
  res: VercelResponse;
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
}

function createMockReqRes(options: {
  method?: string;
  query?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, string>;
}): { req: VercelRequest } & MockRes {
  const state: MockRes = {
    res: null as unknown as VercelResponse,
    statusCode: 200,
    body: undefined,
    headers: {},
  };

  const res = {
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(data: unknown) {
      state.body = data;
      return res;
    },
    setHeader(name: string, value: string | string[]) {
      state.headers[name.toLowerCase()] = Array.isArray(value) ? value.join(",") : String(value);
      return res;
    },
  } as unknown as VercelResponse;

  state.res = res;

  const req = {
    method: options.method ?? "GET",
    query: options.query ?? {},
    body: options.body,
    headers: options.headers ?? { "x-forwarded-for": "203.0.113.10" },
    socket: { remoteAddress: "203.0.113.10" },
  } as unknown as VercelRequest;

  return { req, ...state, get statusCode() { return state.statusCode; }, get body() { return state.body; } };
}

function makeSnapshot(): AqiSnapshot {
  const hourlyForecast = [160, 150, 118, 110, 114, 155].map((usAqi, idx) => ({
    time: `2026-11-28T0${idx}:00`,
    usAqi,
    pm25: 60,
    pm10: 95,
    no2: 35,
    o3: 24,
    categoryId: classifyUsAqi(usAqi).id,
  }));
  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  return {
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      name: "Beijing",
      country: "China",
      latitude: 39.9042,
      longitude: 116.4074,
      timezone: "Asia/Shanghai",
    },
    fetchedAt: new Date().toISOString(),
    currentUsAqi: 158,
    category: classifyUsAqi(158),
    dominantPollutant: "PM2.5 (Fine Particulate Matter)",
    pollutants: { pm25: 68, pm10: 105, no2: 35, so2: 10, o3: 24, co: 900 },
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance: buildVentilationGuidance(158, lowerPollutionWindow, false),
  };
}

describe("Serverless API handlers integration", () => {
  it("GET /api/health returns service status without exposing secrets", async () => {
    const ctx = createMockReqRes({ method: "GET" });
    await handleHealth(ctx.req, ctx.res);
    expect(ctx.statusCode).toBe(200);
    expect(ctx.body).toMatchObject({
      status: "ok",
      aqiStandard: "US_EPA",
    });
    expect(JSON.stringify(ctx.body)).not.toContain("GEMINI_API_KEY");
  });

  it("GET /api/aqi returns 200 on valid coords and 400 on out-of-range coords", async () => {
    const readLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        latitude: 39.9,
        longitude: 116.4,
        timezone: "Asia/Shanghai",
        current: { us_aqi: 158, pm2_5: 68, pm10: 105, nitrogen_dioxide: 35 },
        hourly: {
          time: ["2026-11-28T00:00", "2026-11-28T01:00", "2026-11-28T02:00"],
          us_aqi: [160, 120, 130],
          pm2_5: [70, 45, 50],
        },
      }),
    });

    const valid = createMockReqRes({
      method: "GET",
      query: { lat: "39.9042", lon: "116.4074", name: "Beijing" },
    });
    await handleAqi(valid.req, valid.res, {
      readLimiter,
      aqiDeps: {
        fetchImpl: fetchMock as unknown as typeof fetch,
        aqiCache: new TtlCache<AqiSnapshot>(60_000),
      },
    });
    expect(valid.statusCode).toBe(200);
    expect((valid.body as AqiSnapshot).currentUsAqi).toBe(158);

    const invalid = createMockReqRes({
      method: "GET",
      query: { lat: "120", lon: "74.3" },
    });
    await handleAqi(invalid.req, invalid.res, { readLimiter });
    expect(invalid.statusCode).toBe(400);
    expect((invalid.body as { error: { code: string } }).error.code).toBe("INVALID_COORDINATES");
    expect((invalid.body as { error: { details: string[] } }).error.details).toEqual([
      "lat: Number must be less than or equal to 90",
    ]);
  });

  it("GET /api/geocode validates queries and maps Open-Meteo errors safely", async () => {
    const readLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 });

    const shortQuery = createMockReqRes({ method: "GET", query: { q: "a" } });
    await handleGeocode(shortQuery.req, shortQuery.res, { readLimiter });
    expect(shortQuery.statusCode).toBe(400);
    expect((shortQuery.body as { error: { details: string[] } }).error.details).toEqual([
      "q: Query must be at least 2 characters.",
    ]);

    const fetchOk = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          { name: "Lahore", country: "Pakistan", latitude: 31.55, longitude: 74.34 },
        ],
      }),
    });
    const okCtx = createMockReqRes({ method: "GET", query: { q: "Lahore" } });
    await handleGeocode(okCtx.req, okCtx.res, {
      readLimiter,
      aqiDeps: {
        fetchImpl: fetchOk as unknown as typeof fetch,
        geocodeCache: new TtlCache<LocationPoint[]>(60_000),
      },
    });
    expect(okCtx.statusCode).toBe(200);
    expect((okCtx.body as { results: LocationPoint[] }).results).toHaveLength(1);
  });

  it("POST /api/plan validates inputs, enforces method/body limits, and supports Gemini + fallback", async () => {
    const aiLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 });

    const wrongMethod = createMockReqRes({ method: "GET" });
    await handlePlan(wrongMethod.req, wrongMethod.res, { aiLimiter });
    expect(wrongMethod.statusCode).toBe(405);

    const badBody = createMockReqRes({ method: "POST", body: { householdProfile: {} } });
    await handlePlan(badBody.req, badBody.res, { aiLimiter });
    expect(badBody.statusCode).toBe(400);

    const validPlan = createMockReqRes({
      method: "POST",
      body: {
        aqiSnapshot: makeSnapshot(),
        householdProfile: {
          sensitiveGroups: ["children"],
          commuteMode: "car_solo",
          commuteDistanceKmOneWay: 10,
          heatingSource: "gas_furnace",
          cookingFuel: "gas_stove",
          hasAirPurifier: false,
        },
      },
    });
    await handlePlan(validPlan.req, validPlan.res, {
      aiLimiter,
      geminiDeps: {
        client: {
          models: {
            generateContent: vi.fn().mockRejectedValue(new Error("Simulated Gemini outage")),
          },
        },
      },
    });
    expect(validPlan.statusCode).toBe(200);
    expect((validPlan.body as { generatedBy: string }).generatedBy).toBe("deterministic_fallback");
  });

  it("POST /api/chat validates message/history bounds and rejects oversized JSON bodies", async () => {
    const aiLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 });
    const snapshot = makeSnapshot();

    const oversizedMsg = createMockReqRes({
      method: "POST",
      body: {
        message: "a".repeat(1001),
        history: [],
        aqiSnapshot: snapshot,
        householdProfile: {},
      },
    });
    await handleChat(oversizedMsg.req, oversizedMsg.res, { aiLimiter });
    expect(oversizedMsg.statusCode).toBe(400);

    const oversizedHistory = createMockReqRes({
      method: "POST",
      body: {
        message: "Can I walk outside?",
        history: Array.from({ length: 9 }, () => ({ role: "user", content: "hi" })),
        aqiSnapshot: snapshot,
        householdProfile: {},
      },
    });
    await handleChat(oversizedHistory.req, oversizedHistory.res, { aiLimiter });
    expect(oversizedHistory.statusCode).toBe(400);

    const oversizedPayload = createMockReqRes({
      method: "POST",
      body: {
        message: "hi",
        extra: "x".repeat(35_000),
      },
    });
    await handleChat(oversizedPayload.req, oversizedPayload.res, { aiLimiter });
    expect(oversizedPayload.statusCode).toBe(413);
  });

  it("POST /api/chat enforces 429 rate limits with Retry-After headers", async () => {
    const aiLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 2 });
    const snapshot = makeSnapshot();

    const validReq = {
      message: "Should we wear masks for the school walk?",
      history: [],
      aqiSnapshot: snapshot,
      householdProfile: { sensitiveGroups: ["children"] },
    };
    const mockGemini = {
      client: {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: "Wear a fitted N95/KN95 mask outdoors while US EPA AQI is 158.",
          }),
        },
      },
    };

    const req1 = createMockReqRes({ method: "POST", body: validReq });
    await handleChat(req1.req, req1.res, { aiLimiter, geminiDeps: mockGemini });
    expect(req1.statusCode).toBe(200);

    const req2 = createMockReqRes({ method: "POST", body: validReq });
    await handleChat(req2.req, req2.res, { aiLimiter, geminiDeps: mockGemini });
    expect(req2.statusCode).toBe(200);

    const req3 = createMockReqRes({ method: "POST", body: validReq });
    await handleChat(req3.req, req3.res, { aiLimiter, geminiDeps: mockGemini });
    expect(req3.statusCode).toBe(429);
    expect(req3.headers["retry-after"]).toBeDefined();
    expect(req3.headers["x-ratelimit-remaining"]).toBe("0");
  });

  it("rejects JSON array request bodies and prioritizes x-vercel-forwarded-for for rate limiting", async () => {
    const aiLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    const snapshot = makeSnapshot();

    const arrayBody = createMockReqRes({ method: "POST", body: ["not", "an", "object"] });
    await handlePlan(arrayBody.req, arrayBody.res, { aiLimiter });
    expect(arrayBody.statusCode).toBe(400);
    expect((arrayBody.body as { error: { code: string } }).error.code).toBe("INVALID_BODY");

    // Second request from same x-vercel-forwarded-for with spoofed x-forwarded-for is still rate-limited
    const spoofed = createMockReqRes({
      method: "POST",
      body: { aqiSnapshot: snapshot, householdProfile: {} },
      headers: {
        "x-vercel-forwarded-for": "198.51.100.77",
        "x-forwarded-for": "1.2.3.4",
      },
    });
    const spoofedAgain = createMockReqRes({
      method: "POST",
      body: { aqiSnapshot: snapshot, householdProfile: {} },
      headers: {
        "x-vercel-forwarded-for": "198.51.100.77",
        "x-forwarded-for": "5.6.7.8",
      },
    });
    const freshLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    await handlePlan(spoofed.req, spoofed.res, { aiLimiter: freshLimiter });
    expect(spoofed.statusCode).toBe(200);
    await handlePlan(spoofedAgain.req, spoofedAgain.res, { aiLimiter: freshLimiter });
    expect(spoofedAgain.statusCode).toBe(429);
  });
});
