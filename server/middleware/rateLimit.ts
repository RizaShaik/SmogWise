/**
 * In-memory sliding-window rate limiter for hackathon / single-instance deployments.
 *
 * LIMITATION: Because Vercel Serverless Functions can scale across ephemeral instances
 * and cold starts reset memory, this limiter does NOT enforce a global distributed quota.
 * For production multi-instance deployments, replace the backing store with Redis/Upstash.
 */
export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxTrackedKeys: number;

  constructor(config: RateLimitConfig) {
    this.windowMs = config.windowMs;
    this.maxRequests = config.maxRequests;
    this.maxTrackedKeys = config.maxTrackedKeys ?? 2000;
  }

  check(key: string, now = Date.now()): RateLimitDecision {
    const windowStart = now - this.windowMs;
    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestInWindow + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(now);
    if (!this.hits.has(key) && this.hits.size >= this.maxTrackedKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }
    this.hits.set(key, recent);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  clear(): void {
    this.hits.clear();
  }
}

export const readEndpointRateLimiter = new InMemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
});

export const aiEndpointRateLimiter = new InMemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
});
