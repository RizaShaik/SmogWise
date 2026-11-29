import type {
  HourlyForecastPoint,
  RelativeLowerPollutionWindow,
  VentilationGuidance,
  VentilationStatus,
} from "../../shared/schemas.js";
import { classifyUsAqi } from "./aqi.js";

export const INDOOR_SENSOR_DISCLAIMER =
  "No indoor air quality sensor is connected. Guidance below is derived solely from outdoor US EPA AQI readings and hourly forecast trends—not measured indoor pollutant levels.";

/**
 * Finds the contiguous window (default 3 hours) with the lowest average US AQI
 * in the upcoming forecast. Always frames the window as *relatively lower pollution*
 * rather than a guaranteed safe period.
 */
export function findRelativelyLowerPollutionWindow(
  hourlyForecast: HourlyForecastPoint[],
  windowHours = 3
): RelativeLowerPollutionWindow | null {
  if (hourlyForecast.length === 0) {
    return null;
  }

  const effectiveLength = Math.min(windowHours, hourlyForecast.length);
  const peakUsAqi24h = Math.max(...hourlyForecast.map((point) => point.usAqi));

  let bestStartIndex = 0;
  let bestAvgAqi = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= hourlyForecast.length - effectiveLength; i++) {
    const slice = hourlyForecast.slice(i, i + effectiveLength);
    const avg = slice.reduce((sum, p) => sum + p.usAqi, 0) / slice.length;
    if (avg < bestAvgAqi) {
      bestAvgAqi = avg;
      bestStartIndex = i;
    }
  }

  const bestSlice = hourlyForecast.slice(bestStartIndex, bestStartIndex + effectiveLength);
  const firstPoint = bestSlice[0];
  const lastPoint = bestSlice[bestSlice.length - 1];
  if (!firstPoint || !lastPoint) {
    return null;
  }

  const minUsAqi = Math.min(...bestSlice.map((p) => p.usAqi));
  const maxUsAqi = Math.max(...bestSlice.map((p) => p.usAqi));
  const pm25Values = bestSlice
    .map((p) => p.pm25)
    .filter((v): v is number => v !== null && v !== undefined);
  const averagePm25 =
    pm25Values.length > 0
      ? Math.round((pm25Values.reduce((sum, v) => sum + v, 0) / pm25Values.length) * 10) / 10
      : null;

  const roundedAvg = Math.round(bestAvgAqi);
  const isElevatedThroughout = roundedAvg > 100;
  const category = classifyUsAqi(roundedAvg);

  const summary = isElevatedThroughout
    ? `Relatively lower-pollution window (avg US AQI ${roundedAvg} — ${category.label}, vs. 24h peak ${Math.round(peakUsAqi24h)}). Air remains elevated; keep outdoor time brief and consider a well-fitted N95/KN95 mask.`
    : `Relatively lower-pollution window (avg US AQI ${roundedAvg} — ${category.label}, vs. 24h peak ${Math.round(peakUsAqi24h)}). Best relative period in the forecast for essential outdoor errands.`;

  return {
    startTime: firstPoint.time,
    endTime: lastPoint.time,
    averageUsAqi: roundedAvg,
    minUsAqi: Math.round(minUsAqi),
    maxUsAqi: Math.round(maxUsAqi),
    averagePm25,
    peakUsAqi24h: Math.round(peakUsAqi24h),
    isElevatedThroughout,
    summary,
  };
}

/**
 * Generates outdoor-aware indoor ventilation guidance without making unsupported claims
 * about unmeasured indoor air quality.
 */
export function buildVentilationGuidance(
  currentUsAqi: number,
  bestRelativeWindow: RelativeLowerPollutionWindow | null,
  hasAirPurifier = false
): VentilationGuidance {
  const roundedAqi = Math.round(currentUsAqi);
  const purifierNote = hasAirPurifier
    ? "Run your HEPA air purifier continuously on medium/high in occupied rooms, especially bedrooms."
    : "If available, run an indoor HEPA air purifier (or a DIY MERV-13 box-fan filter) in the main living/sleeping room.";

  let status: VentilationStatus;
  let headline: string;
  let rationale: string;
  let recommendedActions: string[];

  if (roundedAqi <= 50) {
    status = "favorable_to_ventilate";
    headline = "Outdoor air is currently Good — cross-ventilation is favorable";
    rationale = `Current outdoor US EPA AQI is ${roundedAqi} (Good), making natural window ventilation helpful for clearing indoor CO2 and cooking moisture.`;
    recommendedActions = [
      "Open opposite windows for 15–20 minutes if outdoor conditions remain Good.",
      "Use a kitchen range hood vented outdoors (or crack a nearby window) while cooking.",
      "Check the 24-hour forecast before evening temperature inversions trap pollutants near the ground.",
    ];
  } else if (roundedAqi <= 100) {
    status = "brief_window_only";
    headline = "Moderate outdoor air — prefer brief airing during the lowest-pollution window";
    rationale = `Current outdoor US EPA AQI is ${roundedAqi} (Moderate). Continuous open windows can bring outdoor particles inside; target short airing during the relatively lower-pollution hours.`;
    recommendedActions = [
      "Limit window opening to brief 10–15 minute cross-ventilation during the lowest forecasted outdoor AQI window.",
      "Run kitchen exhaust fans while cooking and avoid burning candles, incense, or indoor wood.",
      purifierNote,
    ];
  } else if (roundedAqi <= 150) {
    status = "limit_outdoor_air";
    headline = "Unhealthy for Sensitive Groups — keep windows mostly closed";
    rationale = `Current outdoor US EPA AQI is ${roundedAqi}. Leaving windows open allows elevated outdoor fine particulates to infiltrate indoor spaces.`;
    recommendedActions = [
      "Keep exterior windows and doors closed during peak smog hours; seal obvious window drafts.",
      "Only crack windows briefly if needed to clear heavy indoor cooking smoke, preferably during the relatively lower-pollution forecast window.",
      purifierNote,
      "Avoid vacuuming without a HEPA filter or burning incense/candles, which resuspend or add indoor particles.",
    ];
  } else {
    status = "keep_sealed_filter_indoors";
    headline = "High outdoor smog — keep windows sealed and minimize indoor particle sources";
    rationale = `Current outdoor US EPA AQI is ${roundedAqi} (${classifyUsAqi(roundedAqi).label}). Natural window ventilation will introduce high outdoor PM2.5 into your home.`;
    recommendedActions = [
      "Keep windows and exterior doors closed and seal visible gaps with weatherstripping or damp towels during severe spikes.",
      purifierNote,
      "Minimize indoor combustion (avoid wood fireplaces, candles, incense, and unvented heaters; use electric cooking or vented exhaust if available).",
      "Switch HVAC/AC systems to recirculate mode with a clean MERV-13 filter if supported.",
    ];
  }

  return {
    status,
    headline,
    rationale,
    bestRelativeWindow,
    hasIndoorSensorData: false,
    indoorSensorDisclaimer: INDOOR_SENSOR_DISCLAIMER,
    recommendedActions,
  };
}
