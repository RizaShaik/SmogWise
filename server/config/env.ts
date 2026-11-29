export interface ServerConfig {
  geminiApiKey: string | undefined;
  geminiModel: string;
  upstreamTimeoutMs: number;
}

export function getServerConfig(): ServerConfig {
  const rawTimeout = Number(process.env.UPSTREAM_TIMEOUT_MS ?? 8000);
  const upstreamTimeoutMs = Number.isFinite(rawTimeout)
    ? Math.min(20000, Math.max(1000, Math.round(rawTimeout)))
    : 8000;

  const rawKey = process.env.GEMINI_API_KEY?.trim();
  const geminiApiKey = rawKey && rawKey !== "your_gemini_api_key_here" ? rawKey : undefined;

  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

  return {
    geminiApiKey,
    geminiModel,
    upstreamTimeoutMs,
  };
}
