import { describe, expect, it, vi } from "vitest";
import { classifyUsAqi, POLLUTANT_UNITS_NOTE, US_AQI_STANDARD_LABEL } from "@server/domain/aqi";
import { buildVentilationGuidance, findRelativelyLowerPollutionWindow } from "@server/domain/windows";
import {
  generateGroundedChatReply,
  generatePersonalizedPlan,
  type GeminiClientLike,
} from "@server/services/gemini";
import type { AqiSnapshot, HouseholdProfile } from "@shared/schemas";

function makeSnapshot(fetchedAt = "2026-11-28T15:00:00.000Z"): AqiSnapshot {
  const hourlyForecast = [195, 180, 145, 128, 132, 175].map((usAqi, idx) => ({
    time: `2026-11-28T0${idx}:00`,
    usAqi,
    pm25: Math.round(usAqi * 0.55),
    pm10: Math.round(usAqi * 0.85),
    no2: 40,
    o3: 25,
    categoryId: classifyUsAqi(usAqi).id,
  }));
  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  return {
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      name: "New Delhi",
      country: "India",
      latitude: 28.6139,
      longitude: 77.209,
      timezone: "Asia/Kolkata",
    },
    fetchedAt,
    currentUsAqi: 185,
    category: classifyUsAqi(185),
    dominantPollutant: "PM2.5 (Fine Particulate Matter)",
    pollutants: { pm25: 102, pm10: 160, no2: 45, so2: 12, o3: 25, co: 1200 },
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance: buildVentilationGuidance(185, lowerPollutionWindow, true),
  };
}

const SAMPLE_PROFILE: HouseholdProfile = {
  sensitiveGroups: ["children", "respiratory_condition"],
  commuteMode: "car_solo",
  commuteDistanceKmOneWay: 10,
  heatingSource: "gas_furnace",
  cookingFuel: "gas_stove",
  hasAirPurifier: true,
};

describe("Gemini grounded planner & chat service", () => {
  it("merges valid Gemini structured plan output with deterministic emission numbers", async () => {
    const mockClient: GeminiClientLike = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            headline: "High-Smog Day Plan for New Delhi (US AQI 185)",
            routineSlots: [
              {
                period: "evening",
                timeWindow: "5:00 PM – 10:00 PM",
                outdoorGuidance: "Avoid evening outdoor play as inversions rebuild.",
                lowEmissionAction: "Keep thermostat modest and seal drafts.",
                protectiveAction: "Run bedroom HEPA purifier continuously.",
              },
              {
                period: "morning",
                timeWindow: "6:00 AM – 10:00 AM",
                outdoorGuidance: "Limit children's outdoor wait time during peak morning smog.",
                lowEmissionAction: "Use metro or carpool instead of solo driving.",
                protectiveAction: "Wear a fitted N95/KN95 respirator outdoors.",
              },
              {
                period: "midday",
                timeWindow: "11:00 AM – 4:00 PM",
                outdoorGuidance: "Use the relatively lower-pollution window (2:00 AM–4:00 AM) briefly if needed.",
                lowEmissionAction: "Combine daytime errands to avoid extra cold starts.",
                protectiveAction: "Keep windows closed and use indoor filtration.",
              },
            ],
            indoorPriorityTips: [
              "Keep windows sealed during Unhealthy outdoor conditions.",
              "Run kitchen exhaust while cooking on gas.",
            ],
            communityActionTip: "Coordinate school carpools with neighbors to reduce morning idling.",
          }),
        }),
      },
    };

    const plan = await generatePersonalizedPlan(makeSnapshot(), SAMPLE_PROFILE, {
      client: mockClient,
      nowMs: Date.parse("2026-11-28T15:10:00.000Z"),
    });

    expect(plan.generatedBy).toBe("gemini");
    expect(plan.headline).toContain("New Delhi");
    // Ensures canonical morning -> midday -> evening ordering regardless of Gemini order
    expect(plan.routineSlots.map((s) => s.period)).toEqual(["morning", "midday", "evening"]);
    // Deterministic emission values are preserved
    expect(plan.totalDailyEmissionSavings.co2eKgPerDay).toBeGreaterThan(0);
    expect(plan.indoorGuidance.hasIndoorSensorData).toBe(false);
  });

  it("falls back to deterministic plan when Gemini returns invalid JSON or missing slots", async () => {
    const malformedClient: GeminiClientLike = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: "{not-valid-json",
        }),
      },
    };

    const planFromMalformed = await generatePersonalizedPlan(makeSnapshot(), SAMPLE_PROFILE, {
      client: malformedClient,
    });
    expect(planFromMalformed.generatedBy).toBe("deterministic_fallback");
    expect(planFromMalformed.routineSlots).toHaveLength(3);

    const missingPeriodClient: GeminiClientLike = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            headline: "Incomplete slots",
            routineSlots: [
              {
                period: "morning",
                timeWindow: "6-10",
                outdoorGuidance: "Stay inside",
                lowEmissionAction: "Transit",
                protectiveAction: "Mask",
              },
              {
                period: "morning",
                timeWindow: "6-10",
                outdoorGuidance: "Stay inside",
                lowEmissionAction: "Transit",
                protectiveAction: "Mask",
              },
              {
                period: "midday",
                timeWindow: "11-4",
                outdoorGuidance: "Brief",
                lowEmissionAction: "Batch",
                protectiveAction: "Filter",
              },
            ],
            indoorPriorityTips: ["Tip one here", "Tip two here"],
            communityActionTip: "Coordinate carpools.",
          }),
        }),
      },
    };

    const planFromIncomplete = await generatePersonalizedPlan(makeSnapshot(), SAMPLE_PROFILE, {
      client: missingPeriodClient,
    });
    expect(planFromIncomplete.generatedBy).toBe("deterministic_fallback");
  });

  it("falls back gracefully when Gemini times out or throws", async () => {
    const slowClient: GeminiClientLike = {
      models: {
        generateContent: vi.fn(
          () =>
            new Promise<{ text?: string }>((resolve) => {
              setTimeout(() => resolve({ text: "late" }), 200);
            })
        ),
      },
    };

    const plan = await generatePersonalizedPlan(makeSnapshot(), SAMPLE_PROFILE, {
      client: slowClient,
      timeoutMs: 20,
    });
    expect(plan.generatedBy).toBe("deterministic_fallback");
  });

  it("grounds chat replies in live AQI context and discloses stale snapshots in fallback", async () => {
    const generateMock = vi.fn().mockResolvedValue({
      text: "At US EPA AQI 185 (Unhealthy), keep windows closed and run your HEPA filter.",
    });
    const mockClient: GeminiClientLike = {
      models: { generateContent: generateMock },
    };

    const freshRes = await generateGroundedChatReply(
      {
        message: "Should I open my windows now?",
        history: [{ role: "user", content: "Hi" }],
        aqiSnapshot: makeSnapshot("2026-11-28T15:00:00.000Z"),
        householdProfile: SAMPLE_PROFILE,
      },
      {
        client: mockClient,
        nowMs: Date.parse("2026-11-28T15:15:00.000Z"),
      }
    );

    expect(freshRes.generatedBy).toBe("gemini");
    expect(freshRes.referencedUsAqi).toBe(185);
    expect(generateMock).toHaveBeenCalledTimes(1);

    const callConfig = generateMock.mock.calls[0]?.[0]?.config as {
      systemInstruction?: string;
    };
    expect(callConfig.systemInstruction).toContain("US EPA AQI");
    expect(callConfig.systemInstruction).toContain("hasIndoorSensorData");

    // Stale snapshot (>2 hours old) with failing Gemini triggers fallback with stale warning
    const failingClient: GeminiClientLike = {
      models: {
        generateContent: vi.fn().mockRejectedValue(new Error("Service unavailable")),
      },
    };
    const nowMs = Date.parse("2026-11-28T15:30:00.000Z");
    const boundaryFallback = await generateGroundedChatReply(
      {
        message: "Is the air still unhealthy?",
        history: [],
        aqiSnapshot: makeSnapshot("2026-11-28T13:30:00.000Z"),
        householdProfile: SAMPLE_PROFILE,
      },
      { client: failingClient, nowMs }
    );
    expect(boundaryFallback.reply).not.toContain("over 2 hours old");

    const staleFallback = await generateGroundedChatReply(
      {
        message: "Is the air still unhealthy?",
        history: [],
        aqiSnapshot: makeSnapshot("2026-11-28T13:29:59.999Z"),
        householdProfile: SAMPLE_PROFILE,
      },
      {
        client: failingClient,
        nowMs,
      }
    );

    expect(staleFallback.generatedBy).toBe("deterministic_fallback");
    expect(staleFallback.reply).toContain("over 2 hours old");
  });
});
