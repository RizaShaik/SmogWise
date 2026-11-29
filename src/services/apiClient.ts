import { z } from "zod";
import {
  AqiSnapshotSchema,
  ChatResponseSchema,
  GeocodeResultSchema,
  HealthResponseSchema,
  PlanResponseSchema,
  type AqiSnapshot,
  type ChatRequest,
  type ChatResponse,
  type HealthResponse,
  type LocationPoint,
  type PlanRequest,
  type PlanResponse,
} from "@shared/schemas";

export type { HealthResponse };

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: string[];

  constructor(statusCode: number, code: string, message: string, details?: string[]) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

async function requestJson<T>(
  url: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: RequestInit
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError(0, "NETWORK_ERROR", "Network connection failed. Please check your connection and retry.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiClientError(
      response.status,
      "INVALID_RESPONSE",
      `Server returned an unreadable response (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    const errObj = isRecord(payload) && isRecord(payload.error) ? payload.error : undefined;
    throw new ApiClientError(
      response.status,
      typeof errObj?.code === "string" ? errObj.code : "HTTP_ERROR",
      typeof errObj?.message === "string"
        ? errObj.message
        : `Request failed with HTTP ${response.status}.`,
      isStringArray(errObj?.details) ? errObj.details : undefined
    );
  }

  const validated = schema.safeParse(payload);
  if (!validated.success) {
    throw new ApiClientError(
      response.status,
      "SCHEMA_MISMATCH",
      "Received unexpected data format from the server."
    );
  }

  return validated.data;
}

export async function fetchHealthApi(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson("/api/health", HealthResponseSchema, { method: "GET", signal });
}

export async function searchLocationsApi(
  query: string,
  signal?: AbortSignal
): Promise<LocationPoint[]> {
  const params = new URLSearchParams({ q: query });
  const data = await requestJson(`/api/geocode?${params.toString()}`, GeocodeResultSchema, {
    method: "GET",
    signal,
  });
  return data.results;
}

export async function fetchAqiApi(
  location: LocationPoint,
  hasAirPurifier: boolean,
  signal?: AbortSignal
): Promise<AqiSnapshot> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    name: location.name,
    timezone: location.timezone || "auto",
    hasAirPurifier: String(hasAirPurifier),
  });
  if (location.country) params.set("country", location.country);
  if (location.admin1) params.set("admin1", location.admin1);

  return requestJson(`/api/aqi?${params.toString()}`, AqiSnapshotSchema, {
    method: "GET",
    signal,
  });
}

export async function generatePlanApi(
  payload: PlanRequest,
  signal?: AbortSignal
): Promise<PlanResponse> {
  return requestJson("/api/plan", PlanResponseSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function sendChatApi(
  payload: ChatRequest,
  signal?: AbortSignal
): Promise<ChatResponse> {
  return requestJson("/api/chat", ChatResponseSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}
