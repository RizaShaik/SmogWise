import type { AqiCategoryId, AqiCategoryMeta, PollutantReadings } from "../../shared/schemas.js";

export const US_AQI_STANDARD_LABEL = "US EPA AQI (0–500 scale)";
export const POLLUTANT_UNITS_NOTE =
  "Pollutant concentrations are reported in µg/m³; AQI values and health categories follow the US EPA AQI standard.";

const CATEGORY_METADATA: Record<AqiCategoryId, AqiCategoryMeta> = {
  good: {
    id: "good",
    label: "Good",
    rangeLabel: "0–50",
    generalAdvice:
      "Air quality is satisfactory and poses little or no risk for most outdoor activities.",
    sensitiveGroupAdvice:
      "Normal outdoor routines are suitable; continue monitoring if winter inversions are forecast.",
  },
  moderate: {
    id: "moderate",
    label: "Moderate",
    rangeLabel: "51–100",
    generalAdvice:
      "Air quality is acceptable, though unusually sensitive individuals may experience mild symptoms.",
    sensitiveGroupAdvice:
      "People with asthma, heart disease, children, and older adults should consider moderating prolonged heavy outdoor exertion.",
  },
  unhealthy_sensitive: {
    id: "unhealthy_sensitive",
    label: "Unhealthy for Sensitive Groups",
    rangeLabel: "101–150",
    generalAdvice:
      "General public is less likely to be affected, but sensitive groups face elevated respiratory risk.",
    sensitiveGroupAdvice:
      "Children, older adults, and people with respiratory or cardiovascular conditions should reduce prolonged or heavy outdoor exertion and schedule errands during lower-pollution hours.",
  },
  unhealthy: {
    id: "unhealthy",
    label: "Unhealthy",
    rangeLabel: "151–200",
    generalAdvice:
      "Everyone may begin to experience health effects; keep outdoor exertion short and low-intensity.",
    sensitiveGroupAdvice:
      "Sensitive groups should avoid prolonged or heavy outdoor exertion and wear a well-fitted N95/KN95 respirator when commuting outdoors.",
  },
  very_unhealthy: {
    id: "very_unhealthy",
    label: "Very Unhealthy",
    rangeLabel: "201–300",
    generalAdvice:
      "Health alert: risk of respiratory irritation increases significantly for everyone.",
    sensitiveGroupAdvice:
      "Sensitive groups should remain indoors with filtered air where possible and avoid outdoor physical exertion.",
  },
  hazardous: {
    id: "hazardous",
    label: "Hazardous",
    rangeLabel: "301+",
    generalAdvice:
      "Health warning of emergency conditions: everyone should avoid outdoor exertion and minimize outdoor exposure.",
    sensitiveGroupAdvice:
      "Remain indoors with windows sealed and active HEPA/MERV-13 filtration if available; wear a well-fitted N95/FFP2+ mask if outdoor travel is unavoidable.",
  },
};

export function classifyUsAqi(usAqi: number): AqiCategoryMeta {
  const rounded = Math.max(0, Math.round(usAqi));
  if (rounded <= 50) return CATEGORY_METADATA.good;
  if (rounded <= 100) return CATEGORY_METADATA.moderate;
  if (rounded <= 150) return CATEGORY_METADATA.unhealthy_sensitive;
  if (rounded <= 200) return CATEGORY_METADATA.unhealthy;
  if (rounded <= 300) return CATEGORY_METADATA.very_unhealthy;
  return CATEGORY_METADATA.hazardous;
}

/**
 * Computes US EPA AQI (2024 revised PM2.5 breakpoints) from 24h-equivalent PM2.5 concentration (µg/m³).
 * Used only as a deterministic fallback if an upstream hourly record omits `us_aqi`.
 */
export function pm25ToUsAqi(pm25UgM3: number): number {
  const c = Math.max(0, Math.floor(pm25UgM3 * 10) / 10);
  const breakpoints: Array<[number, number, number, number]> = [
    [0.0, 9.0, 0, 50],
    [9.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 125.4, 151, 200],
    [125.5, 225.4, 201, 300],
    [225.5, 325.4, 301, 400],
    [325.5, 500.4, 401, 500],
  ];

  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

/**
 * Estimates dominant pollutant using relative exceedance against WHO 2021 short-term guideline benchmarks
 * so concentrations in µg/m³ are compared consistently when AQI sub-indices are not individually returned.
 */
export function identifyDominantPollutant(pollutants: PollutantReadings): string {
  const benchmarks: Array<{ key: keyof PollutantReadings; label: string; referenceUgM3: number }> = [
    { key: "pm25", label: "PM2.5 (Fine Particulate Matter)", referenceUgM3: 15 },
    { key: "pm10", label: "PM10 (Coarse Particulate Matter)", referenceUgM3: 45 },
    { key: "no2", label: "NO2 (Nitrogen Dioxide)", referenceUgM3: 25 },
    { key: "o3", label: "O3 (Ground-Level Ozone)", referenceUgM3: 100 },
    { key: "so2", label: "SO2 (Sulfur Dioxide)", referenceUgM3: 40 },
    { key: "co", label: "CO (Carbon Monoxide)", referenceUgM3: 4000 },
  ];

  let topLabel = "PM2.5 (Fine Particulate Matter)";
  let topRatio = -1;

  for (const item of benchmarks) {
    const value = pollutants[item.key];
    if (value !== null && value !== undefined) {
      const ratio = value / item.referenceUgM3;
      if (ratio > topRatio) {
        topRatio = ratio;
        topLabel = item.label;
      }
    }
  }

  return topLabel;
}
