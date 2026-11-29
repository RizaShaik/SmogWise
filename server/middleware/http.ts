import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { z } from "zod";
import type { InMemoryRateLimiter } from "./rateLimit.js";

export const MAX_JSON_BODY_BYTES = 32 * 1024;

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: string[];
  };
}

export function formatZodIssueDetails(issues: z.ZodIssue[]): string[] {
  return issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

export function sendError(
  res: VercelResponse,
  statusCode: number,
  code: string,
  message: string,
  details?: string[]
): void {
  const body: ApiErrorBody = {
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
    },
  };
  res.status(statusCode).json(body);
}

export function getClientIp(req: VercelRequest): string {
  const vercelForwarded = req.headers["x-vercel-forwarded-for"];
  if (typeof vercelForwarded === "string" && vercelForwarded.trim().length > 0) {
    return vercelForwarded.split(",")[0]?.trim() || "unknown";
  }

  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim().length > 0) {
    return realIp.trim();
  }

  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(",")[0]?.trim() || "unknown";
  }
  return req.socket?.remoteAddress || "unknown";
}

export function enforceMethod(
  req: VercelRequest,
  res: VercelResponse,
  allowedMethod: "GET" | "POST"
): boolean {
  if (req.method !== allowedMethod) {
    res.setHeader("Allow", allowedMethod);
    sendError(res, 405, "METHOD_NOT_ALLOWED", `Method ${req.method ?? "UNKNOWN"} not allowed.`);
    return false;
  }
  return true;
}

export function enforceRateLimit(
  req: VercelRequest,
  res: VercelResponse,
  limiter: InMemoryRateLimiter,
  scope: string
): boolean {
  const ip = getClientIp(req);
  const decision = limiter.check(`${scope}:${ip}`);
  res.setHeader("X-RateLimit-Remaining", String(decision.remaining));

  if (!decision.allowed) {
    res.setHeader("Retry-After", String(decision.retryAfterSeconds));
    sendError(
      res,
      429,
      "RATE_LIMIT_EXCEEDED",
      `Too many requests. Please retry in ${decision.retryAfterSeconds} seconds.`
    );
    return false;
  }
  return true;
}

export function parseJsonBody<T>(
  req: VercelRequest,
  res: VercelResponse,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  maxBytes = MAX_JSON_BODY_BYTES
): T | null {
  const contentLengthHeader = req.headers["content-length"];
  if (typeof contentLengthHeader === "string") {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds maximum allowed size.");
      return null;
    }
  }

  let payload: unknown = req.body;
  if (typeof payload === "string") {
    if (Buffer.byteLength(payload, "utf8") > maxBytes) {
      sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds maximum allowed size.");
      return null;
    }
    try {
      payload = JSON.parse(payload);
    } catch {
      sendError(res, 400, "INVALID_JSON", "Malformed JSON request body.");
      return null;
    }
  }

  if (payload === undefined || payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    sendError(res, 400, "INVALID_BODY", "Request body must be a JSON object.");
    return null;
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(payload), "utf8");
  if (serializedSize > maxBytes) {
    sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds maximum allowed size.");
    return null;
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`);
    sendError(res, 400, "VALIDATION_ERROR", "Invalid request payload.", details);
    return null;
  }

  return parsed.data;
}

export function getQueryStringParam(
  query: VercelRequest["query"],
  key: string
): string | undefined {
  const raw = query[key];
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0].trim();
  return undefined;
}
