import { describe, expect, it, vi } from "vitest";
import { TtlCache } from "@server/services/cache";
import {
  fetchAqiSnapshot,
  searchLocations,
  UpstreamServiceError,
} from "@server/services/aqiProvider";
import type { AqiSnapshot, LocationPoint } from "@shared/schemas";

const VALID_OPEN_METEO_AQI = {
  latitude: 31.55,
  longitude: 74.34,
  timezone: "Asia/Karachi",
  current: {
    time: "2026-11-28T15:00",
    us_aqi: 184,
    pm2_5: 102.4,
    pm10: 155.2,
    nitrogen_dioxide: 48.1,
    sulphur_dioxide: 12.3,
    ozone: 22.0,
    carbon_monoxide: 1250.0,
  },
  hourly: {
    time: [
      "2026-11-28T00:00",
      "2026-11-28T01:00",
      "2026-11-28T02:00",
      "2026-11-28T03:00",
      "2026-11-28T04:00",
      "2026-11-28T05:00",
    ],
    us_aqi: [210, 195, 165, 130, 125, 140],
    pm2_5: [120, 110, 88, 60, 56, 68],
    pm10: [170, 160, 135, 95, 90, 108],
    nitrogen_dioxide: [55, 50, 44, 32, 30, 38],
    ozone: [18, 19, 24, 34, 36, 30],
  },
};

describe("Open-Meteo AQI & Geocoding provider", () => {
  it("fetches, validates, and caches AQI snapshots under the US_EPA standard", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => VALID_OPEN_METEO_AQI,
    });
    const aqiCache = new TtlCache<AqiSnapshot>(60_000);
    const location: LocationPoint = {
      name: "Lahore",
      country: "Pakistan",
      latitude: 31.5497,
      longitude: 74.3436,
      timezone: "auto",
    };

    const first = await fetchAqiSnapshot(location, false, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      aqiCache,
    });
    expect(first.aqiStandard).toBe("US_EPA");
    expect(first.currentUsAqi).toBe(184);
    expect(first.category.id).toBe("unhealthy");
    expect(first.lowerPollutionWindow?.startTime).toBe("2026-11-28T03:00");
    expect(first.ventilationGuidance.hasIndoorSensorData).toBe(false);

    // Second call within TTL uses cache and adapts purifier flag without calling fetch again
    const second = await fetchAqiSnapshot(location, true, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      aqiCache,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.ventilationGuidance.recommendedActions.some((a) => a.includes("HEPA"))).toBe(
      true
    );
  });

  it("throws 504 UpstreamServiceError when Open-Meteo times out", async () => {
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    const fetchMock = vi.fn().mockRejectedValue(abortError);

    await expect(
      fetchAqiSnapshot(
        { name: "Delhi", latitude: 28.61, longitude: 77.2, timezone: "auto" },
        false,
        {
          fetchImpl: fetchMock as unknown as typeof fetch,
          aqiCache: new TtlCache<AqiSnapshot>(60_000),
          timeoutMs: 50,
        }
      )
    ).rejects.toMatchObject({
      code: "UPSTREAM_TIMEOUT",
      statusCode: 504,
    } satisfies Partial<UpstreamServiceError>);
  });

  it("throws 502 UpstreamServiceError on malformed Open-Meteo AQI responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ unexpected: true }),
    });

    await expect(
      fetchAqiSnapshot(
        { name: "Milan", latitude: 45.46, longitude: 9.19, timezone: "auto" },
        false,
        {
          fetchImpl: fetchMock as unknown as typeof fetch,
          aqiCache: new TtlCache<AqiSnapshot>(60_000),
        }
      )
    ).rejects.toMatchObject({
      code: "UPSTREAM_MALFORMED",
      statusCode: 502,
    } satisfies Partial<UpstreamServiceError>);
  });

  it("searches and caches geocoding results, and rejects upstream HTTP failures", async () => {
    const geocodeCache = new TtlCache<LocationPoint[]>(60_000);
    const fetchOk = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          {
            name: "Salt Lake City",
            country: "United States",
            admin1: "Utah",
            latitude: 40.7608,
            longitude: -111.891,
            timezone: "America/Denver",
          },
        ],
      }),
    });

    const locations = await searchLocations("Salt Lake", {
      fetchImpl: fetchOk as unknown as typeof fetch,
      geocodeCache,
    });
    expect(locations).toHaveLength(1);
    expect(locations[0]?.name).toBe("Salt Lake City");

    // Cached second hit
    await searchLocations("salt lake", {
      fetchImpl: fetchOk as unknown as typeof fetch,
      geocodeCache,
    });
    expect(fetchOk).toHaveBeenCalledTimes(1);

    const fetchFail = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    await expect(
      searchLocations("Beijing", {
        fetchImpl: fetchFail as unknown as typeof fetch,
        geocodeCache: new TtlCache<LocationPoint[]>(60_000),
      })
    ).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      statusCode: 502,
    } satisfies Partial<UpstreamServiceError>);
  });
});
