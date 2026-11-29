import { describe, expect, it } from "vitest";
import {
  ChatRequestSchema,
  HealthResponseSchema,
  HouseholdProfileSchema,
  LocationPointSchema,
} from "@shared/schemas";

describe("Shared Zod validation schemas", () => {
  it("rejects out-of-range geographic coordinates", () => {
    const invalidLat = LocationPointSchema.safeParse({
      name: "Invalid",
      latitude: 95,
      longitude: 10,
    });
    expect(invalidLat.success).toBe(false);

    const invalidLon = LocationPointSchema.safeParse({
      name: "Invalid",
      latitude: 10,
      longitude: -190,
    });
    expect(invalidLon.success).toBe(false);
  });

  it("applies safe defaults to partial household profiles", () => {
    const parsed = HouseholdProfileSchema.parse({});
    expect(parsed.commuteMode).toBe("car_solo");
    expect(parsed.commuteDistanceKmOneWay).toBe(10);
    expect(parsed.hasAirPurifier).toBe(false);
  });

  it("enforces message length limits on chat requests", () => {
    const tooLong = "x".repeat(1001);
    const result = ChatRequestSchema.safeParse({
      message: tooLong,
      history: [],
      aqiSnapshot: {},
      householdProfile: {},
    });
    expect(result.success).toBe(false);
  });

  it("accepts health responses and requires geminiConfigured", () => {
    const parsed = HealthResponseSchema.parse({
      status: "ok",
      timestamp: "2026-11-29T00:00:00.000Z",
      aqiStandard: "US_EPA",
      geminiConfigured: false,
    });
    expect(parsed.geminiConfigured).toBe(false);
    expect(
      HealthResponseSchema.safeParse({
        status: "ok",
        timestamp: "2026-11-29T00:00:00.000Z",
        aqiStandard: "US_EPA",
      }).success
    ).toBe(false);
  });
});
