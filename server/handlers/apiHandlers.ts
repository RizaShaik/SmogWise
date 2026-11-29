import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { ChatRequestSchema, HealthResponseSchema, PlanRequestSchema } from "../../shared/schemas.js";
import { getServerConfig } from "../config/env.js";
import {
  enforceMethod,
  enforceRateLimit,
  getQueryStringParam,
  parseJsonBody,
  sendError,
} from "../middleware/http.js";
import {
  aiEndpointRateLimiter,
  readEndpointRateLimiter,
  type InMemoryRateLimiter,
} from "../middleware/rateLimit.js";
import {
  fetchAqiSnapshot,
  searchLocations,
  UpstreamServiceError,
  type AqiProviderDeps,
} from "../services/aqiProvider.js";
import {
  generateGroundedChatReply,
  generatePersonalizedPlan,
  type GeminiServiceDeps,
} from "../services/gemini.js";

const AqiQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).default("Selected Location"),
  country: z.string().trim().max(80).optional(),
  admin1: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(80).default("auto"),
  hasAirPurifier: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

const GeocodeQuerySchema = z.object({
  q: z.string().trim().min(2, "Query must be at least 2 characters.").max(80),
});

export interface HandlerDeps {
  aqiDeps?: AqiProviderDeps;
  geminiDeps?: GeminiServiceDeps;
  readLimiter?: InMemoryRateLimiter;
  aiLimiter?: InMemoryRateLimiter;
}

function handleUpstreamError(res: VercelResponse, error: unknown): void {
  if (error instanceof UpstreamServiceError) {
    sendError(res, error.statusCode, error.code, error.message);
    return;
  }
  sendError(res, 500, "INTERNAL_ERROR", "An unexpected server error occurred.");
}

export async function handleHealth(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!enforceMethod(req, res, "GET")) return;
  const config = getServerConfig();
  res.status(200).json(
    HealthResponseSchema.parse({
      status: "ok",
      timestamp: new Date().toISOString(),
      aqiStandard: "US_EPA",
      geminiConfigured: Boolean(config.geminiApiKey),
    })
  );
}

export async function handleGeocode(
  req: VercelRequest,
  res: VercelResponse,
  deps: HandlerDeps = {}
): Promise<void> {
  if (!enforceMethod(req, res, "GET")) return;
  if (!enforceRateLimit(req, res, deps.readLimiter ?? readEndpointRateLimiter, "geocode")) {
    return;
  }

  const parsed = GeocodeQuerySchema.safeParse({
    q: getQueryStringParam(req.query, "q") ?? "",
  });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    sendError(res, 400, "INVALID_QUERY", "Invalid location search query.", details);
    return;
  }

  try {
    const results = await searchLocations(parsed.data.q, deps.aqiDeps);
    res.status(200).json({ results });
  } catch (error) {
    handleUpstreamError(res, error);
  }
}

export async function handleAqi(
  req: VercelRequest,
  res: VercelResponse,
  deps: HandlerDeps = {}
): Promise<void> {
  if (!enforceMethod(req, res, "GET")) return;
  if (!enforceRateLimit(req, res, deps.readLimiter ?? readEndpointRateLimiter, "aqi")) {
    return;
  }

  const parsed = AqiQuerySchema.safeParse({
    lat: getQueryStringParam(req.query, "lat"),
    lon: getQueryStringParam(req.query, "lon"),
    name: getQueryStringParam(req.query, "name") || "Selected Location",
    country: getQueryStringParam(req.query, "country"),
    admin1: getQueryStringParam(req.query, "admin1"),
    timezone: getQueryStringParam(req.query, "timezone") || "auto",
    hasAirPurifier: getQueryStringParam(req.query, "hasAirPurifier"),
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    sendError(res, 400, "INVALID_COORDINATES", "Invalid location coordinates or parameters.", details);
    return;
  }

  try {
    const snapshot = await fetchAqiSnapshot(
      {
        name: parsed.data.name,
        country: parsed.data.country,
        admin1: parsed.data.admin1,
        latitude: parsed.data.lat,
        longitude: parsed.data.lon,
        timezone: parsed.data.timezone,
      },
      parsed.data.hasAirPurifier,
      deps.aqiDeps
    );
    res.status(200).json(snapshot);
  } catch (error) {
    handleUpstreamError(res, error);
  }
}

export async function handlePlan(
  req: VercelRequest,
  res: VercelResponse,
  deps: HandlerDeps = {}
): Promise<void> {
  if (!enforceMethod(req, res, "POST")) return;
  if (!enforceRateLimit(req, res, deps.aiLimiter ?? aiEndpointRateLimiter, "plan")) {
    return;
  }

  const body = parseJsonBody(req, res, PlanRequestSchema);
  if (!body) return;

  try {
    const plan = await generatePersonalizedPlan(
      body.aqiSnapshot,
      body.householdProfile,
      deps.geminiDeps
    );
    res.status(200).json(plan);
  } catch {
    sendError(res, 500, "PLAN_ERROR", "Unable to generate personalized plan.");
  }
}

export async function handleChat(
  req: VercelRequest,
  res: VercelResponse,
  deps: HandlerDeps = {}
): Promise<void> {
  if (!enforceMethod(req, res, "POST")) return;
  if (!enforceRateLimit(req, res, deps.aiLimiter ?? aiEndpointRateLimiter, "chat")) {
    return;
  }

  const body = parseJsonBody(req, res, ChatRequestSchema);
  if (!body) return;

  try {
    const response = await generateGroundedChatReply(body, deps.geminiDeps);
    res.status(200).json(response);
  } catch {
    sendError(res, 500, "CHAT_ERROR", "Unable to process assistant request.");
  }
}
