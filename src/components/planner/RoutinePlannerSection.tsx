import { useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Users,
} from "lucide-react";
import type {
  AqiSnapshot,
  CommuteMode,
  CookingFuel,
  HeatingSource,
  HouseholdProfile,
  PlanResponse,
  SensitiveGroup,
} from "@shared/schemas";

interface RoutinePlannerSectionProps {
  snapshot: AqiSnapshot | null;
  profile: HouseholdProfile;
  onUpdateProfile: (next: HouseholdProfile) => void;
  plan: PlanResponse | null;
  planLoading: boolean;
  planError: string | null;
  planStale: boolean;
  onRegeneratePlan: () => void;
}

const SENSITIVE_GROUP_OPTIONS: Array<{ value: SensitiveGroup; label: string }> = [
  { value: "children", label: "Children" },
  { value: "older_adults", label: "Older adults (65+)" },
  { value: "respiratory_condition", label: "Asthma or respiratory sensitivity" },
  { value: "cardiovascular_condition", label: "Heart / cardiovascular sensitivity" },
  { value: "outdoor_worker", label: "Outdoor worker" },
];

const COMMUTE_OPTIONS: Array<{ value: CommuteMode; label: string }> = [
  { value: "car_solo", label: "Solo car" },
  { value: "carpool", label: "Carpool" },
  { value: "public_transit", label: "Public transit" },
  { value: "walk_bike", label: "Walk or bike" },
  { value: "remote", label: "Remote / home-based" },
];

const HEATING_OPTIONS: Array<{ value: HeatingSource; label: string }> = [
  { value: "gas_furnace", label: "Gas furnace / boiler" },
  { value: "electric_heat_pump", label: "Electric / heat pump" },
  { value: "wood_or_biomass", label: "Wood or biomass stove" },
  { value: "coal_or_kerosene", label: "Coal or kerosene heater" },
  { value: "none_or_district", label: "District heating / none" },
];

const COOKING_OPTIONS: Array<{ value: CookingFuel; label: string }> = [
  { value: "gas_stove", label: "Gas stove" },
  { value: "electric_or_induction", label: "Electric or induction" },
  { value: "biomass_or_solid", label: "Wood / charcoal / solid fuel" },
];

function PeriodIcon({ period }: { period: "morning" | "midday" | "evening" }) {
  switch (period) {
    case "morning":
      return <Sunrise className="h-4 w-4 text-amber-700" aria-hidden="true" />;
    case "midday":
      return <Sun className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
    case "evening":
      return <Sunset className="h-4 w-4 text-indigo-700" aria-hidden="true" />;
  }
}

export function RoutinePlannerSection({
  snapshot,
  profile,
  onUpdateProfile,
  plan,
  planLoading,
  planError,
  planStale,
  onRegeneratePlan,
}: RoutinePlannerSectionProps) {
  const [profileExpanded, setProfileExpanded] = useState(true);

  if (!snapshot) {
    return null;
  }

  function toggleSensitiveGroup(group: SensitiveGroup) {
    const exists = profile.sensitiveGroups.includes(group);
    const next = exists
      ? profile.sensitiveGroups.filter((g) => g !== group)
      : [...profile.sensitiveGroups, group];
    onUpdateProfile({ ...profile, sensitiveGroups: next });
  }

  return (
    <section
      id="routine-section"
      aria-labelledby="routine-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 id="routine-heading" className="text-lg font-bold text-slate-900">
              Personalized Low-Emission Daily Routine
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Tailored to {snapshot.location.name}&apos;s live US EPA AQI ({snapshot.currentUsAqi}),
            24-hour forecast, and your optional household preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {plan && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              {plan.generatedBy === "gemini"
                ? "Gemini Grounded Synthesis"
                : "Deterministic Rule Engine"}
            </span>
          )}
          <button
            type="button"
            onClick={onRegeneratePlan}
            disabled={planLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${planLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{planLoading ? "Generating..." : "Update Routine"}</span>
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <button
          type="button"
          aria-expanded={profileExpanded}
          aria-controls="household-profile-form"
          onClick={() => setProfileExpanded((open) => !open)}
          className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-900"
        >
          <span>Household &amp; Commute Preferences (Stored Locally Only)</span>
          {profileExpanded ? (
            <ChevronUp className="h-4 w-4 text-slate-600" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-600" aria-hidden="true" />
          )}
        </button>

        {profileExpanded && (
          <div id="household-profile-form" className="mt-4 space-y-4">
            <p className="text-xs text-slate-600">
              Preferences stay in your browser&apos;s local storage and are never saved in a server
              database. Sensitive health categories are strictly optional and help calibrate outdoor
              exertion and masking guidance.
            </p>

            <fieldset>
              <legend className="text-xs font-semibold text-slate-800">
                Optional Household Sensitivities
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {SENSITIVE_GROUP_OPTIONS.map((option) => {
                  const checked = profile.sensitiveGroups.includes(option.value);
                  return (
                    <label
                      key={option.value}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        checked
                          ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSensitiveGroup(option.value)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="commute-mode-select"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Primary Commute
                </label>
                <select
                  id="commute-mode-select"
                  value={profile.commuteMode}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      commuteMode: e.target.value as CommuteMode,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {COMMUTE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="commute-distance-input"
                  className="block text-xs font-semibold text-slate-800"
                >
                  One-Way Distance (km)
                </label>
                <input
                  id="commute-distance-input"
                  type="number"
                  min={0}
                  max={150}
                  value={profile.commuteDistanceKmOneWay}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    const bounded = Number.isFinite(num) ? Math.min(150, Math.max(0, num)) : 0;
                    onUpdateProfile({ ...profile, commuteDistanceKmOneWay: bounded });
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="heating-source-select"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Home Heating
                </label>
                <select
                  id="heating-source-select"
                  value={profile.heatingSource}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      heatingSource: e.target.value as HeatingSource,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {HEATING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cooking-fuel-select"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Cooking Fuel
                </label>
                <select
                  id="cooking-fuel-select"
                  value={profile.cookingFuel}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cookingFuel: e.target.value as CookingFuel,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {COOKING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={profile.hasAirPurifier}
                onChange={(e) =>
                  onUpdateProfile({ ...profile, hasAirPurifier: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
              />
              <span>Household has an indoor HEPA air purifier</span>
            </label>
          </div>
        )}
      </div>

      {planStale && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          <span>Preferences changed. Click &ldquo;Update Routine&rdquo; to apply them to your plan.</span>
          <button
            type="button"
            onClick={onRegeneratePlan}
            className="rounded-lg bg-amber-800 px-3 py-1 font-semibold text-white hover:bg-amber-900"
          >
            Apply Changes
          </button>
        </div>
      )}

      {planError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {planError}
          </span>
          <button
            type="button"
            onClick={onRegeneratePlan}
            className="rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {planLoading && !plan && (
        <div aria-busy="true" className="mt-4 grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      )}

      {plan && (
        <div className="mt-5 space-y-4">
          <p className="text-sm font-semibold text-slate-900">{plan.headline}</p>

          <div className="grid gap-4 md:grid-cols-3">
            {plan.routineSlots.map((slot) => (
              <article
                key={slot.period}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-stone-50/60 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold capitalize text-slate-900">
                      <PeriodIcon period={slot.period} />
                      {slot.period === "midday" ? "Afternoon / Midday" : slot.period}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      {slot.timeWindow}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                    <div>
                      <span className="font-semibold text-slate-900">Action &amp; Reason: </span>
                      {slot.outdoorGuidance}
                    </div>
                    <div>
                      <span className="font-semibold text-emerald-900">Low-Emission Alternative: </span>
                      {slot.lowEmissionAction}
                    </div>
                    <div className="flex items-start gap-1.5 rounded-lg bg-white p-2.5 ring-1 ring-slate-200/80">
                      <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>
                        <strong className="text-slate-900">Protection: </strong>
                        {slot.protectiveAction}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <strong className="text-slate-900">Community Action Tip: </strong>
              {plan.communityActionTip}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">{plan.medicalDisclaimer}</p>
        </div>
      )}
    </section>
  );
}
