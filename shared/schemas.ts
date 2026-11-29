import { z } from "zod";

export const AqiStandardSchema = z.literal("US_EPA");
export type AqiStandard = z.infer<typeof AqiStandardSchema>;

export const AqiCategoryIdSchema = z.enum([
  "good",
  "moderate",
  "unhealthy_sensitive",
  "unhealthy",
  "very_unhealthy",
  "hazardous",
]);
export type AqiCategoryId = z.infer<typeof AqiCategoryIdSchema>;

export const SensitiveGroupSchema = z.enum([
  "children",
  "older_adults",
  "respiratory_condition",
  "cardiovascular_condition",
  "outdoor_worker",
]);
export type SensitiveGroup = z.infer<typeof SensitiveGroupSchema>;

export const CommuteModeSchema = z.enum([
  "car_solo",
  "carpool",
  "public_transit",
  "walk_bike",
  "remote",
]);
export type CommuteMode = z.infer<typeof CommuteModeSchema>;

export const HeatingSourceSchema = z.enum([
  "electric_heat_pump",
  "gas_furnace",
  "wood_or_biomass",
  "coal_or_kerosene",
  "none_or_district",
]);
export type HeatingSource = z.infer<typeof HeatingSourceSchema>;

export const CookingFuelSchema = z.enum([
  "electric_or_induction",
  "gas_stove",
  "biomass_or_solid",
]);
export type CookingFuel = z.infer<typeof CookingFuelSchema>;

export const HouseholdProfileSchema = z.object({
  sensitiveGroups: z.array(SensitiveGroupSchema).max(5).default([]),
  commuteMode: CommuteModeSchema.default("car_solo"),
  commuteDistanceKmOneWay: z.number().min(0).max(150).default(10),
  heatingSource: HeatingSourceSchema.default("gas_furnace"),
  cookingFuel: CookingFuelSchema.default("gas_stove"),
  hasAirPurifier: z.boolean().default(false),
});
export type HouseholdProfile = z.infer<typeof HouseholdProfileSchema>;

export const LocationPointSchema = z.object({
  name: z.string().trim().min(1).max(120),
  country: z.string().trim().max(80).optional(),
  admin1: z.string().trim().max(80).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().trim().max(80).default("auto"),
});
export type LocationPoint = z.infer<typeof LocationPointSchema>;

export const PollutantReadingsSchema = z.object({
  pm25: z.number().min(0).nullable(),
  pm10: z.number().min(0).nullable(),
  no2: z.number().min(0).nullable(),
  so2: z.number().min(0).nullable(),
  o3: z.number().min(0).nullable(),
  co: z.number().min(0).nullable(),
});
export type PollutantReadings = z.infer<typeof PollutantReadingsSchema>;

export const AqiCategoryMetaSchema = z.object({
  id: AqiCategoryIdSchema,
  label: z.string(),
  rangeLabel: z.string(),
  generalAdvice: z.string(),
  sensitiveGroupAdvice: z.string(),
});
export type AqiCategoryMeta = z.infer<typeof AqiCategoryMetaSchema>;

export const HourlyForecastPointSchema = z.object({
  time: z.string(),
  usAqi: z.number().min(0),
  pm25: z.number().min(0).nullable(),
  pm10: z.number().min(0).nullable(),
  no2: z.number().min(0).nullable(),
  o3: z.number().min(0).nullable(),
  categoryId: AqiCategoryIdSchema,
});
export type HourlyForecastPoint = z.infer<typeof HourlyForecastPointSchema>;

export const RelativeLowerPollutionWindowSchema = z.object({
  startTime: z.string(),
  endTime: z.string(),
  averageUsAqi: z.number().min(0),
  minUsAqi: z.number().min(0),
  maxUsAqi: z.number().min(0),
  averagePm25: z.number().min(0).nullable(),
  peakUsAqi24h: z.number().min(0),
  isElevatedThroughout: z.boolean(),
  summary: z.string(),
});
export type RelativeLowerPollutionWindow = z.infer<typeof RelativeLowerPollutionWindowSchema>;

export const VentilationStatusSchema = z.enum([
  "favorable_to_ventilate",
  "brief_window_only",
  "limit_outdoor_air",
  "keep_sealed_filter_indoors",
]);
export type VentilationStatus = z.infer<typeof VentilationStatusSchema>;

export const VentilationGuidanceSchema = z.object({
  status: VentilationStatusSchema,
  headline: z.string(),
  rationale: z.string(),
  bestRelativeWindow: RelativeLowerPollutionWindowSchema.nullable(),
  hasIndoorSensorData: z.literal(false),
  indoorSensorDisclaimer: z.string(),
  recommendedActions: z.array(z.string()),
});
export type VentilationGuidance = z.infer<typeof VentilationGuidanceSchema>;

export const AqiSnapshotSchema = z.object({
  aqiStandard: AqiStandardSchema,
  standardLabel: z.string(),
  unitsNote: z.string(),
  location: LocationPointSchema,
  fetchedAt: z.string(),
  currentUsAqi: z.number().min(0),
  category: AqiCategoryMetaSchema,
  dominantPollutant: z.string(),
  pollutants: PollutantReadingsSchema,
  hourlyForecast: z.array(HourlyForecastPointSchema).min(1).max(48),
  lowerPollutionWindow: RelativeLowerPollutionWindowSchema.nullable(),
  ventilationGuidance: VentilationGuidanceSchema,
});
export type AqiSnapshot = z.infer<typeof AqiSnapshotSchema>;

export const SustainableSwapSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.enum(["commute", "heating", "cooking", "timing"]),
  summary: z.string(),
  emissionReduction: z.object({
    co2eKgPerDay: z.number().min(0),
    pm25GramsPerDay: z.number().min(0),
    applicable: z.boolean(),
    note: z.string(),
  }),
  personalExposureReduction: z.object({
    estimatedPercentRange: z.string(),
    basis: z.string(),
  }),
  formula: z.string(),
  assumptions: z.array(z.string()),
  sourceReference: z.string(),
});
export type SustainableSwap = z.infer<typeof SustainableSwapSchema>;

export const RoutineSlotSchema = z.object({
  period: z.enum(["morning", "midday", "evening"]),
  timeWindow: z.string(),
  outdoorGuidance: z.string(),
  lowEmissionAction: z.string(),
  protectiveAction: z.string(),
});
export type RoutineSlot = z.infer<typeof RoutineSlotSchema>;

export const PlanRequestSchema = z.object({
  aqiSnapshot: AqiSnapshotSchema,
  householdProfile: HouseholdProfileSchema,
});
export type PlanRequest = z.infer<typeof PlanRequestSchema>;

export const GeminiPlanSynthesisSchema = z.object({
  headline: z.string().min(5).max(200),
  routineSlots: z.array(RoutineSlotSchema).length(3),
  indoorPriorityTips: z.array(z.string().min(5).max(240)).min(2).max(5),
  communityActionTip: z.string().min(5).max(280),
});
export type GeminiPlanSynthesis = z.infer<typeof GeminiPlanSynthesisSchema>;

export const PlanResponseSchema = z.object({
  generatedBy: z.enum(["gemini", "deterministic_fallback"]),
  aqiStandard: AqiStandardSchema,
  headline: z.string(),
  routineSlots: z.array(RoutineSlotSchema).length(3),
  indoorGuidance: VentilationGuidanceSchema,
  indoorPriorityTips: z.array(z.string()),
  sustainableSwaps: z.array(SustainableSwapSchema),
  totalDailyEmissionSavings: z.object({
    co2eKgPerDay: z.number().min(0),
    pm25GramsPerDay: z.number().min(0),
    disclaimer: z.string(),
  }),
  communityActionTip: z.string(),
  medicalDisclaimer: z.string(),
});
export type PlanResponse = z.infer<typeof PlanResponseSchema>;

export const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1500),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(ChatMessageSchema).max(8).default([]),
  aqiSnapshot: AqiSnapshotSchema,
  householdProfile: HouseholdProfileSchema,
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  reply: z.string(),
  generatedBy: z.enum(["gemini", "deterministic_fallback"]),
  aqiStandard: AqiStandardSchema,
  referencedUsAqi: z.number().min(0),
  medicalDisclaimer: z.string(),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const GeocodeResultSchema = z.object({
  results: z.array(LocationPointSchema),
});
export type GeocodeResult = z.infer<typeof GeocodeResultSchema>;

export const HealthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  aqiStandard: AqiStandardSchema,
  geminiConfigured: z.boolean(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
