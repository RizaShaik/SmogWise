import type {
  AqiSnapshot,
  HouseholdProfile,
  PlanResponse,
  RoutineSlot,
} from "../../shared/schemas.js";
import { calculateSustainableSwaps } from "./impact.js";

export const MEDICAL_DISCLAIMER =
  "SmogWise provides general environmental information and public health guidance based on US EPA AQI thresholds. It is not medical advice; consult a healthcare professional for asthma, heart, or respiratory care plans.";

export function formatHourLabel(isoTime: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(isoTime);
  if (!match) return isoTime;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:00 ${suffix}`;
}

export function buildDeterministicPlan(
  snapshot: AqiSnapshot,
  profile: HouseholdProfile
): PlanResponse {
  const { swaps, totalDailyEmissionSavings } = calculateSustainableSwaps(profile, snapshot);
  const aqi = Math.round(snapshot.currentUsAqi);
  const hasSensitive = profile.sensitiveGroups.length > 0;
  const bestWin = snapshot.lowerPollutionWindow;
  const bestWinLabel = bestWin
    ? `${formatHourLabel(bestWin.startTime)}–${formatHourLabel(bestWin.endTime)} (avg US AQI ${bestWin.averageUsAqi})`
    : "mid-afternoon hours";

  const commuteAction =
    profile.commuteMode === "car_solo"
      ? "Take public transit, carpool, or combine errands to avoid cold-start winter tailpipe emissions."
      : profile.commuteMode === "remote"
        ? "Work indoors with windows managed per outdoor AQI and defer non-essential driving."
        : "Keep your low-emission commute and choose side streets away from heavy idling traffic.";

  const heatingAction =
    profile.heatingSource === "wood_or_biomass" || profile.heatingSource === "coal_or_kerosene"
      ? "Avoid solid-fuel burning tonight; rely on electric heat or extra layering/draft-sealing."
      : "Maintain a modest thermostat setback (1–2°C) and keep exterior door/window drafts sealed.";

  const maskAdvice =
    aqi > 150 || (hasSensitive && aqi > 100)
      ? "Wear a well-fitted N95/KN95 respirator for outdoor travel and keep rescue inhalers accessible if prescribed."
      : aqi > 100
        ? "Sensitive household members should limit strenuous outdoor exertion and consider a well-fitted N95/KN95 mask."
        : "Normal outdoor travel is generally suitable; monitor hourly trends before evening inversions.";

  const routineSlots: RoutineSlot[] = [
    {
      period: "morning",
      timeWindow: "6:00 AM – 10:00 AM",
      outdoorGuidance:
        aqi > 100
          ? `Morning winter inversions often trap smog (current US AQI ${aqi}). Keep outdoor exercise indoors and shorten school/work waits outdoors.`
          : `Current US AQI is ${aqi} (${snapshot.category.label}). Keep outdoor commutes brisk and check hourly trends.`,
      lowEmissionAction: commuteAction,
      protectiveAction: maskAdvice,
    },
    {
      period: "midday",
      timeWindow: "11:00 AM – 4:00 PM",
      outdoorGuidance: bestWin
        ? `Relatively lower-pollution forecast window: ${bestWinLabel}. ${bestWin.isElevatedThroughout ? "Air remains elevated, so keep outdoor trips brief." : "Best relative window for essential outdoor errands."}`
        : "Check midday US AQI before planning essential outdoor errands.",
      lowEmissionAction:
        "Batch daytime errands into a single trip and turn off vehicle engines while waiting instead of idling.",
      protectiveAction:
        snapshot.ventilationGuidance.status === "favorable_to_ventilate" ||
        snapshot.ventilationGuidance.status === "brief_window_only"
          ? `If airing out indoor spaces is needed, limit to brief ventilation during ${bestWinLabel}.`
          : "Keep windows closed and prioritize indoor air filtration rather than midday airing.",
    },
    {
      period: "evening",
      timeWindow: "5:00 PM – 10:00 PM",
      outdoorGuidance:
        "Evening cooling frequently rebuilds winter inversion layers and raises PM2.5. Shift workouts and family walks indoors.",
      lowEmissionAction: heatingAction,
      protectiveAction: profile.hasAirPurifier
        ? "Run your HEPA purifier on medium/high in bedrooms before sleep and use kitchen exhaust when cooking."
        : "Keep windows sealed overnight, run kitchen exhaust while cooking, and avoid indoor candles or incense.",
    },
  ];

  return {
    generatedBy: "deterministic_fallback",
    aqiStandard: "US_EPA",
    headline: `${snapshot.location.name}: US AQI ${aqi} (${snapshot.category.label}) — Daily Low-Emission & Protection Plan`,
    routineSlots,
    indoorGuidance: snapshot.ventilationGuidance,
    indoorPriorityTips: snapshot.ventilationGuidance.recommendedActions,
    sustainableSwaps: swaps,
    totalDailyEmissionSavings,
    communityActionTip:
      "Share today's lower-pollution window with neighbors and school carpools to coordinate lower-emission trips and discourage outdoor waste or wood burning during inversions.",
    medicalDisclaimer: MEDICAL_DISCLAIMER,
  };
}
