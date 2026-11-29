import { describe, expect, it } from "vitest";
import type { HourlyForecastPoint } from "@shared/schemas";
import {
  buildVentilationGuidance,
  findRelativelyLowerPollutionWindow,
  INDOOR_SENSOR_DISCLAIMER,
} from "@server/domain/windows";

function makeHourlyPoints(aqis: number[]): HourlyForecastPoint[] {
  return aqis.map((usAqi, idx) => {
    const hour = String(idx).padStart(2, "0");
    return {
      time: `2026-11-28T${hour}:00`,
      usAqi,
      pm25: Math.round(usAqi * 0.6),
      pm10: Math.round(usAqi * 0.9),
      no2: 35,
      o3: 25,
      categoryId: usAqi <= 50 ? "good" : usAqi <= 100 ? "moderate" : usAqi <= 150 ? "unhealthy_sensitive" : "unhealthy",
    };
  });
}

describe("Relative lower-pollution window & indoor ventilation guidance", () => {
  it("finds the lowest 3-hour window and frames it as relatively lower pollution (never guaranteed safe)", () => {
    const forecast = makeHourlyPoints([180, 175, 165, 120, 115, 118, 170, 195]);
    const win = findRelativelyLowerPollutionWindow(forecast, 3);

    expect(win).not.toBeNull();
    expect(win?.startTime).toBe("2026-11-28T03:00");
    expect(win?.endTime).toBe("2026-11-28T05:00");
    expect(win?.averageUsAqi).toBe(118);
    expect(win?.isElevatedThroughout).toBe(true);
    expect(win?.summary.toLowerCase()).toContain("relatively lower-pollution window");
    expect(win?.summary.toLowerCase()).not.toContain("guaranteed safe");
  });

  it("handles clean-air days where average AQI is <= 100", () => {
    const forecast = makeHourlyPoints([65, 55, 42, 38, 40, 62]);
    const win = findRelativelyLowerPollutionWindow(forecast, 3);

    expect(win).not.toBeNull();
    expect(win?.isElevatedThroughout).toBe(false);
    expect(win?.averageUsAqi).toBe(40);
  });

  it("never claims indoor sensor readings and adapts ventilation status to outdoor AQI", () => {
    const windowStub = findRelativelyLowerPollutionWindow(makeHourlyPoints([190, 160, 155, 170]), 3);
    const highSmog = buildVentilationGuidance(185, windowStub, true);

    expect(highSmog.status).toBe("keep_sealed_filter_indoors");
    expect(highSmog.hasIndoorSensorData).toBe(false);
    expect(highSmog.indoorSensorDisclaimer).toBe(INDOOR_SENSOR_DISCLAIMER);
    expect(highSmog.recommendedActions.some((a) => a.includes("HEPA"))).toBe(true);

    const goodAir = buildVentilationGuidance(32, windowStub, false);
    expect(goodAir.status).toBe("favorable_to_ventilate");
    expect(goodAir.hasIndoorSensorData).toBe(false);
  });

  it("handles empty and short forecast arrays without throwing", () => {
    expect(findRelativelyLowerPollutionWindow([], 3)).toBeNull();
    const singleHour = findRelativelyLowerPollutionWindow(makeHourlyPoints([142]), 3);
    expect(singleHour?.averageUsAqi).toBe(142);
    expect(singleHour?.startTime).toBe("2026-11-28T00:00");
  });
});
