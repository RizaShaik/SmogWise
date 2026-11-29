import { AirVent, Flame, Home, Info, ShieldCheck, Sparkles } from "lucide-react";
import type { AqiSnapshot, HouseholdProfile, PlanResponse } from "@shared/schemas";
import { VENTILATION_STATUS_STYLES } from "../../utils/aqiTheme";
import { formatHourFull } from "../../utils/formatters";

interface IndoorAdvisorSectionProps {
  snapshot: AqiSnapshot | null;
  profile: HouseholdProfile;
  plan: PlanResponse | null;
}

export function IndoorAdvisorSection({
  snapshot,
  profile,
  plan,
}: IndoorAdvisorSectionProps) {
  if (!snapshot) {
    return null;
  }

  const guidance = plan?.indoorGuidance ?? snapshot.ventilationGuidance;
  const statusStyle = VENTILATION_STATUS_STYLES[guidance.status];
  const priorityTips =
    plan?.indoorPriorityTips && plan.indoorPriorityTips.length > 0
      ? plan.indoorPriorityTips
      : guidance.recommendedActions;

  return (
    <section
      id="indoor-section"
      aria-labelledby="indoor-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Home className="h-5 w-5 text-emerald-700" aria-hidden="true" />
          <h2 id="indoor-heading" className="text-lg font-bold text-slate-900">
            Indoor Air Quality Advisor
          </h2>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusStyle.badgeClass}`}
        >
          {statusStyle.label}
        </span>
      </div>

      <div
        role="note"
        className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
        <p>
          {guidance.indoorSensorDisclaimer} Outdoor US EPA AQI is{" "}
          <strong>{snapshot.currentUsAqi}</strong> ({snapshot.category.label}); that does not equal
          measured indoor air quality.
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-stone-50/70 p-4">
        <h3 className="text-sm font-bold text-slate-900">{guidance.headline}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">{guidance.rationale}</p>

        {guidance.bestRelativeWindow && (
          <p className="mt-2 text-xs font-medium text-emerald-900">
            Lowest forecasted outdoor AQI window:{" "}
            {formatHourFull(guidance.bestRelativeWindow.startTime)} –{" "}
            {formatHourFull(guidance.bestRelativeWindow.endTime)} (avg US EPA AQI{" "}
            {guidance.bestRelativeWindow.averageUsAqi}).
          </p>
        )}

        <ul className="mt-3 space-y-1.5 text-xs text-slate-800">
          {priorityTips.map((tip) => (
            <li key={tip} className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Flame className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>Cooking &amp; Indoor Combustion</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
            {profile.cookingFuel === "gas_stove"
              ? "Gas burners release indoor NO2. Always run a vented kitchen exhaust hood and use electric kettles or induction where possible."
              : profile.cookingFuel === "biomass_or_solid"
                ? "Avoid solid-fuel cooking indoors during sealed-window smog episodes; shift to electric appliances when available."
                : "Electric/induction avoids combustion NO2, though frying still produces fine particles—run your kitchen hood while cooking."}
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Avoid burning candles, incense, or indoor wood fires while outdoor smog limits
            ventilation.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>Low-Dust Cleaning Practices</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
            Dry sweeping and non-HEPA vacuuming resuspend settled fine dust back into breathing
            zones. Use damp microfiber mopping and wet dusting during severe smog days.
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Leave outdoor shoes at the entry and wipe pets&apos; coats to reduce tracked particulates.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <AirVent className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>HEPA &amp; Budget-Friendly Alternatives</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
            {profile.hasAirPurifier
              ? "Keep your HEPA purifier running continuously in the room where family members spend the most hours (especially bedrooms overnight)."
              : "Commercial HEPA purifiers can be costly. A proven low-cost alternative is a DIY box-fan filter (taping a MERV-13 furnace filter securely to the intake side of a standard box fan)."}
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Designate one interior bedroom as a &ldquo;clean-air room&rdquo; with sealed window
            drafts rather than trying to filter an entire home at once.
          </p>
        </div>
      </div>
    </section>
  );
}
