import { describe, expect, it } from "vitest";
import type { AqiSnapshot, HouseholdProfile } from "@shared/schemas";
import { calculateSustainableSwaps } from "@server/domain/impact";
import { buildDeterministicPlan } from "@server/domain/fallbackPlan";
import { buildVentilationGuidance, findRelativelyLowerPollutionWindow } from "@server/domain/windows";
import { classifyUsAqi, POLLUTANT_UNITS_NOTE, US_AQI_STANDARD_LABEL } from "@server/domain/aqi";

function makeSnapshot(currentUsAqi = 178): AqiSnapshot {
  const hourlyForecast = [190, 175, 145, 130, 135, 185].map((aqi, idx) => ({
    time: `2026-11-28T0${idx}:00`,
    usAqi: aqi,
    pm25: aqi * 0.55,
    pm10: aqi * 0.85,
    no2: 42,
    o3: 24,
    categoryId: classifyUsAqi(aqi).id,
  }));
  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  return {
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      name: "Lahore",
      country: "Pakistan",
      latitude: 31.5497,
      longitude: 74.3436,
      timezone: "Asia/Karachi",
    },
    fetchedAt: "2026-11-28T08:00:00Z",
    currentUsAqi,
    category: classifyUsAqi(currentUsAqi),
    dominantPollutant: "PM2.5 (Fine Particulate Matter)",
    pollutants: { pm25: 98, pm10: 140, no2: 42, so2: 14, o3: 24, co: 1100 },
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance: buildVentilationGuidance(currentUsAqi, lowerPollutionWindow, false),
  };
}

describe("Explainable environmental impact & deterministic plan", () => {
  it("computes transparent CO2e and PM2.5 reductions with explicit formulas and assumptions", () => {
    const profile: HouseholdProfile = {
      sensitiveGroups: ["children"],
      commuteMode: "car_solo",
      commuteDistanceKmOneWay: 10,
      heatingSource: "wood_or_biomass",
      cookingFuel: "gas_stove",
      hasAirPurifier: false,
    };

    const { swaps, totalDailyEmissionSavings } = calculateSustainableSwaps(profile, makeSnapshot());

    const commuteSwap = swaps.find((s) => s.id === "swap_commute_transit");
    expect(commuteSwap).toBeDefined();
    // 20 km * (0.24 - 0.089) = 3.02 kg CO2e
    expect(commuteSwap?.emissionReduction.co2eKgPerDay).toBe(3.02);
    // 20 km * (0.025 - 0.005) = 0.4 g PM2.5
    expect(commuteSwap?.emissionReduction.pm25GramsPerDay).toBe(0.4);
    expect(commuteSwap?.assumptions.length).toBeGreaterThan(0);
    expect(commuteSwap?.formula).toContain("20 km");
    expect(commuteSwap?.personalExposureReduction.basis).toBeTruthy();

    expect(totalDailyEmissionSavings.co2eKgPerDay).toBeGreaterThan(7);
    expect(totalDailyEmissionSavings.pm25GramsPerDay).toBeGreaterThan(45);
  });

  it("does not double-claim commute emission savings when already on remote/transit mode", () => {
    const profile: HouseholdProfile = {
      sensitiveGroups: [],
      commuteMode: "public_transit",
      commuteDistanceKmOneWay: 12,
      heatingSource: "electric_heat_pump",
      cookingFuel: "electric_or_induction",
      hasAirPurifier: true,
    };

    const { swaps } = calculateSustainableSwaps(profile, makeSnapshot(160));
    const timingSwap = swaps.find((s) => s.id === "swap_low_emission_commute_keep");
    expect(timingSwap?.emissionReduction.applicable).toBe(false);
    expect(timingSwap?.emissionReduction.co2eKgPerDay).toBe(0);
    expect(timingSwap?.personalExposureReduction.estimatedPercentRange).toContain("%");
  });

  it("builds a complete 3-slot deterministic fallback plan with US_EPA consistency", () => {
    const profile: HouseholdProfile = {
      sensitiveGroups: ["respiratory_condition"],
      commuteMode: "car_solo",
      commuteDistanceKmOneWay: 8,
      heatingSource: "gas_furnace",
      cookingFuel: "gas_stove",
      hasAirPurifier: true,
    };

    const plan = buildDeterministicPlan(makeSnapshot(178), profile);
    expect(plan.generatedBy).toBe("deterministic_fallback");
    expect(plan.aqiStandard).toBe("US_EPA");
    expect(plan.routineSlots).toHaveLength(3);
    expect(plan.indoorGuidance.hasIndoorSensorData).toBe(false);
    expect(plan.medicalDisclaimer).toBeTruthy();
  });
});
