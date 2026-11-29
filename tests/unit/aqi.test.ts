import { describe, expect, it } from "vitest";
import { classifyUsAqi, identifyDominantPollutant, pm25ToUsAqi } from "@server/domain/aqi";

describe("US EPA AQI domain classification", () => {
  it("classifies boundary values according to US EPA AQI categories", () => {
    expect(classifyUsAqi(0).id).toBe("good");
    expect(classifyUsAqi(50).id).toBe("good");
    expect(classifyUsAqi(51).id).toBe("moderate");
    expect(classifyUsAqi(100).id).toBe("moderate");
    expect(classifyUsAqi(101).id).toBe("unhealthy_sensitive");
    expect(classifyUsAqi(150).id).toBe("unhealthy_sensitive");
    expect(classifyUsAqi(151).id).toBe("unhealthy");
    expect(classifyUsAqi(200).id).toBe("unhealthy");
    expect(classifyUsAqi(201).id).toBe("very_unhealthy");
    expect(classifyUsAqi(300).id).toBe("very_unhealthy");
    expect(classifyUsAqi(301).id).toBe("hazardous");
    expect(classifyUsAqi(480).id).toBe("hazardous");
  });

  it("clamps negative inputs to 0 (Good)", () => {
    expect(classifyUsAqi(-12).id).toBe("good");
  });

  it("converts PM2.5 µg/m³ using revised 2024 US EPA breakpoints", () => {
    expect(pm25ToUsAqi(0)).toBe(0);
    expect(pm25ToUsAqi(9.0)).toBe(50);
    expect(pm25ToUsAqi(35.4)).toBe(100);
    expect(pm25ToUsAqi(55.4)).toBe(150);
    expect(pm25ToUsAqi(125.4)).toBe(200);
    expect(pm25ToUsAqi(600)).toBe(500);
  });

  it("identifies dominant pollutant by WHO short-term guideline ratio", () => {
    const dominant = identifyDominantPollutant({
      pm25: 90,
      pm10: 110,
      no2: 30,
      so2: 10,
      o3: 40,
      co: 900,
    });
    expect(dominant).toContain("PM2.5");
  });
});
