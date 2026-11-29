import { CalendarDays, Clock, Home, Shield } from "lucide-react";
import type { AqiSnapshot, PlanResponse } from "@shared/schemas";
import { formatHourFull, formatLocationLabel } from "../../utils/formatters";
import { CategoryBadge } from "../common/CategoryBadge";

interface TodayOverviewProps {
  snapshot: AqiSnapshot | null;
  plan: PlanResponse | null;
  planLoading: boolean;
}

export function TodayOverview({ snapshot, plan, planLoading }: TodayOverviewProps) {
  if (!snapshot) {
    return null;
  }

  const lowerWin = snapshot.lowerPollutionWindow;
  const guidance = plan?.indoorGuidance ?? snapshot.ventilationGuidance;
  const briefing = plan?.headline ?? snapshot.category.generalAdvice;

  return (
    <section
      id="today-overview"
      aria-labelledby="today-overview-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 id="today-overview-heading" className="text-lg font-bold text-slate-900">
              Today at {formatLocationLabel(snapshot.location)}
            </h2>
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-700">{briefing}</p>
        </div>
        <CategoryBadge category={snapshot.category} />
      </div>

      {planLoading && !plan && (
        <p className="mt-3 text-xs text-slate-600" aria-live="polite">
          Generating a personalized daily routine from live US EPA AQI…
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-stone-50/80 p-3.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Shield className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Outdoor exposure
          </p>
          <p className="mt-1.5 text-sm font-semibold text-slate-900">{snapshot.category.label}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            {snapshot.category.sensitiveGroupAdvice}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-stone-50/80 p-3.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Relatively lower-pollution hours
          </p>
          {lowerWin ? (
            <>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                {formatHourFull(lowerWin.startTime)} – {formatHourFull(lowerWin.endTime)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                Forecast estimate only (avg US AQI {lowerWin.averageUsAqi}). Not a guarantee of safe
                outdoor air.
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              No relatively lower-pollution window is available in the current hourly forecast.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-stone-50/80 p-3.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Home className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Indoor windows
          </p>
          <p className="mt-1.5 text-sm font-semibold text-slate-900">{guidance.headline}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            Derived from outdoor US EPA AQI, not from an indoor sensor.
          </p>
        </div>
      </div>
    </section>
  );
}
