import { z } from "zod";
import {
  AqiSnapshotSchema,
  LocationPointSchema,
  type AqiSnapshot,
  type HourlyForecastPoint,
  type LocationPoint,
  type PollutantReadings,
} from "../../shared/schemas.js";
import {
  classifyUsAqi,
  identifyDominantPollutant,
  pm25ToUsAqi,
  POLLUTANT_UNITS_NOTE,
  US_AQI_STANDARD_LABEL,
} from "../domain/aqi.js";
import {
  buildVentilationGuidance,
  findRelativelyLowerPollutionWindow,
} from "../domain/windows.js";
import { getServerConfig } from "../config/env.js";
import { TtlCache } from "./cache.js";

const OPEN_METEO_AQI_BASE = "https://air-quality-api.open-meteo.com/v1/air-quality";
const OPEN_METEO_GEOCODE_BASE = "https://geocoding-api.open-meteo.com/v1/search";

const OpenMeteoCurrentSchema = z.object({
  time: z.string().optional(),
  us_aqi: z.number().nullable().optional(),
  pm2_5: z.number().nullable().optional(),
  pm10: z.number().nullable().optional(),
  nitrogen_dioxide: z.number().nullable().optional(),
  sulphur_dioxide: z.number().nullable().optional(),
  ozone: z.number().nullable().optional(),
  carbon_monoxide: z.number().nullable().optional(),
});

const OpenMeteoHourlySchema = z.object({
  time: z.array(z.string()).min(1),
  us_aqi: z.array(z.number().nullable()).optional(),
  pm2_5: z.array(z.number().nullable()).optional(),
  pm10: z.array(z.number().nullable()).optional(),
  nitrogen_dioxide: z.array(z.number().nullable()).optional(),
  ozone: z.array(z.number().nullable()).optional(),
});

const OpenMeteoAqiResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().optional(),
  current: OpenMeteoCurrentSchema,
  hourly: OpenMeteoHourlySchema,
});

const OpenMeteoGeocodeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string().min(1),
        country: z.string().optional(),
        admin1: z.string().optional(),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        timezone: z.string().optional(),
      })
    )
    .optional(),
});

export class UpstreamServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode = 502) {
    super(message);
    this.name = "UpstreamServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type FetchLike = typeof fetch;

export interface AqiProviderDeps {
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  aqiCache?: TtlCache<AqiSnapshot>;
  geocodeCache?: TtlCache<LocationPoint[]>;
}

const defaultAqiCache = new TtlCache<AqiSnapshot>(10 * 60 * 1000, 200);
const defaultGeocodeCache = new TtlCache<LocationPoint[]>(30 * 60 * 1000, 300);

function roundNullable(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  return Math.max(0, Math.round(val * 10) / 10);
}

async function fetchJsonWithTimeout(
  url: string,
  fetchImpl: FetchLike,
  timeoutMs: number,
  serviceLabel: string
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new UpstreamServiceError(
        "UPSTREAM_HTTP_ERROR",
        `${serviceLabel} returned HTTP ${response.status}.`,
        502
      );
    }

    return await response.json();
  } catch (error) {
    if (error instanceof UpstreamServiceError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new UpstreamServiceError(
        "UPSTREAM_TIMEOUT",
        `${serviceLabel} request timed out after ${timeoutMs}ms.`,
        504
      );
    }
    throw new UpstreamServiceError(
      "UPSTREAM_NETWORK_ERROR",
      `Unable to reach ${serviceLabel}.`,
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function searchLocations(
  rawQuery: string,
  deps: AqiProviderDeps = {}
): Promise<LocationPoint[]> {
  const query = rawQuery.trim();
  if (query.length < 2 || query.length > 80) {
    throw new UpstreamServiceError("INVALID_QUERY", "Search query must be 2–80 characters.", 400);
  }

  const cache = deps.geocodeCache ?? defaultGeocodeCache;
  const cacheKey = query.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const { upstreamTimeoutMs } = getServerConfig();
  const timeoutMs = deps.timeoutMs ?? upstreamTimeoutMs;
  const fetchImpl = deps.fetchImpl ?? fetch;

  const params = new URLSearchParams({
    name: query,
    count: "6",
    language: "en",
    format: "json",
  });

  const rawJson = await fetchJsonWithTimeout(
    `${OPEN_METEO_GEOCODE_BASE}?${params.toString()}`,
    fetchImpl,
    timeoutMs,
    "Open-Meteo Geocoding API"
  );

  const parsed = OpenMeteoGeocodeResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new UpstreamServiceError(
      "UPSTREAM_MALFORMED",
      "Open-Meteo Geocoding API returned an unexpected payload.",
      502
    );
  }

  const results: LocationPoint[] = (parsed.data.results ?? []).map((item) =>
    LocationPointSchema.parse({
      name: item.name,
      country: item.country,
      admin1: item.admin1,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone ?? "auto",
    })
  );

  cache.set(cacheKey, results);
  return results;
}

export async function fetchAqiSnapshot(
  locationInput: LocationPoint,
  hasAirPurifier = false,
  deps: AqiProviderDeps = {}
): Promise<AqiSnapshot> {
  const location = LocationPointSchema.parse(locationInput);
  const cache = deps.aqiCache ?? defaultAqiCache;
  const cacheKey = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const cached = cache.get(cacheKey);

  if (cached) {
    // Recompute purifier-specific tip text while keeping cached upstream AQI readings
    return {
      ...cached,
      location: {
        ...cached.location,
        name: location.name,
        country: location.country ?? cached.location.country,
        admin1: location.admin1 ?? cached.location.admin1,
      },
      ventilationGuidance: buildVentilationGuidance(
        cached.currentUsAqi,
        cached.lowerPollutionWindow,
        hasAirPurifier
      ),
    };
  }

  const { upstreamTimeoutMs } = getServerConfig();
  const timeoutMs = deps.timeoutMs ?? upstreamTimeoutMs;
  const fetchImpl = deps.fetchImpl ?? fetch;

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current:
      "us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide",
    hourly: "us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone",
    forecast_hours: "24",
    timezone: "auto",
  });

  const rawJson = await fetchJsonWithTimeout(
    `${OPEN_METEO_AQI_BASE}?${params.toString()}`,
    fetchImpl,
    timeoutMs,
    "Open-Meteo Air Quality API"
  );

  const parsed = OpenMeteoAqiResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new UpstreamServiceError(
      "UPSTREAM_MALFORMED",
      "Open-Meteo Air Quality API returned an unexpected payload.",
      502
    );
  }

  const upstream = parsed.data;
  const currentPollutants: PollutantReadings = {
    pm25: roundNullable(upstream.current.pm2_5),
    pm10: roundNullable(upstream.current.pm10),
    no2: roundNullable(upstream.current.nitrogen_dioxide),
    so2: roundNullable(upstream.current.sulphur_dioxide),
    o3: roundNullable(upstream.current.ozone),
    co: roundNullable(upstream.current.carbon_monoxide),
  };

  // Prefer actual upstream US AQI; derive from PM2.5 only if upstream value is null
  let currentUsAqi: number;
  if (
    upstream.current.us_aqi !== null &&
    upstream.current.us_aqi !== undefined &&
    Number.isFinite(upstream.current.us_aqi)
  ) {
    currentUsAqi = Math.max(0, Math.round(upstream.current.us_aqi));
  } else if (currentPollutants.pm25 !== null) {
    currentUsAqi = pm25ToUsAqi(currentPollutants.pm25);
  } else {
    throw new UpstreamServiceError(
      "UPSTREAM_UNAVAILABLE",
      "Air quality data is currently unavailable for this location.",
      502
    );
  }

  const hourlyForecast: HourlyForecastPoint[] = [];
  const limit = Math.min(24, upstream.hourly.time.length);
  for (let i = 0; i < limit; i++) {
    const time = upstream.hourly.time[i];
    if (!time) continue;
    const rawHourAqi = upstream.hourly.us_aqi?.[i];
    const hourPm25 = roundNullable(upstream.hourly.pm2_5?.[i]);
    const hourAqi =
      rawHourAqi !== null && rawHourAqi !== undefined && Number.isFinite(rawHourAqi)
        ? Math.max(0, Math.round(rawHourAqi))
        : hourPm25 !== null
          ? pm25ToUsAqi(hourPm25)
          : currentUsAqi;

    hourlyForecast.push({
      time,
      usAqi: hourAqi,
      pm25: hourPm25,
      pm10: roundNullable(upstream.hourly.pm10?.[i]),
      no2: roundNullable(upstream.hourly.nitrogen_dioxide?.[i]),
      o3: roundNullable(upstream.hourly.ozone?.[i]),
      categoryId: classifyUsAqi(hourAqi).id,
    });
  }

  if (hourlyForecast.length === 0) {
    throw new UpstreamServiceError(
      "UPSTREAM_MALFORMED",
      "Open-Meteo Air Quality API returned no hourly forecast entries.",
      502
    );
  }

  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  const ventilationGuidance = buildVentilationGuidance(
    currentUsAqi,
    lowerPollutionWindow,
    hasAirPurifier
  );

  const snapshot = AqiSnapshotSchema.parse({
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      ...location,
      timezone: upstream.timezone ?? location.timezone,
    },
    fetchedAt: new Date().toISOString(),
    currentUsAqi,
    category: classifyUsAqi(currentUsAqi),
    dominantPollutant: identifyDominantPollutant(currentPollutants),
    pollutants: currentPollutants,
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance,
  });

  cache.set(cacheKey, snapshot);
  return snapshot;
}

export function clearAqiCaches(): void {
  defaultAqiCache.clear();
  defaultGeocodeCache.clear();
}
