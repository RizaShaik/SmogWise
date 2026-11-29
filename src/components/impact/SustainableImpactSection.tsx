import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Info, Leaf } from "lucide-react";
import type { PlanResponse } from "@shared/schemas";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { getTodayStorageKey } from "../../utils/formatters";

interface SustainableImpactSectionProps {
  plan: PlanResponse | null;
  planLoading: boolean;
}

export function SustainableImpactSection({
  plan,
  planLoading,
}: SustainableImpactSectionProps) {
  const todayKey = `smogwise:checklist:${getTodayStorageKey()}`;
  const [completedIds, setCompletedIds] = useLocalStorage<string[]>(
    todayKey,
    [],
    (raw) => (Array.isArray(raw) && raw.every((item) => typeof item === "string") ? raw : null)
  );
  const [expandedFormulaIds, setExpandedFormulaIds] = useState<string[]>([]);

  if (!plan && !planLoading) {
    return null;
  }

  if (planLoading && !plan) {
    return (
      <section
        id="impact-section"
        aria-busy="true"
        className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      />
    );
  }

  if (!plan) return null;

  const swaps = plan.sustainableSwaps;
  const completedCount = swaps.filter((s) => completedIds.includes(s.id)).length;
  const progressPct = swaps.length > 0 ? Math.round((completedCount / swaps.length) * 100) : 0;

  const checkedCo2e =
    Math.round(
      swaps
        .filter((s) => completedIds.includes(s.id) && s.emissionReduction.applicable)
        .reduce((sum, s) => sum + s.emissionReduction.co2eKgPerDay, 0) * 100
    ) / 100;

  const checkedPm25 =
    Math.round(
      swaps
        .filter((s) => completedIds.includes(s.id) && s.emissionReduction.applicable)
        .reduce((sum, s) => sum + s.emissionReduction.pm25GramsPerDay, 0) * 100
    ) / 100;

  function toggleCompleted(id: string) {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleFormula(id: string) {
    setExpandedFormulaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <section
      id="impact-section"
      aria-labelledby="impact-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 id="impact-heading" className="text-lg font-bold text-slate-900">
              Sustainable Alternatives &amp; Explainable Impact
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Deterministic estimates using documented EPA/EMEP/WHO emission factors—never invented by
            generative AI.
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs">
          <span className="font-semibold text-emerald-950">
            Today&apos;s Checked Progress: {completedCount} / {swaps.length}
          </span>
          <div
            role="progressbar"
            aria-label="Daily sustainable action checklist progress"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={swaps.length}
            className="mt-1.5 h-2 w-44 overflow-hidden rounded-full bg-emerald-200"
          >
            <div
              className="h-full bg-emerald-700 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-stone-50/70 p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Checked Community Emission Reduction (Est.)
          </span>
          <div className="mt-1 flex flex-wrap items-baseline gap-4">
            <p className="text-2xl font-bold text-emerald-900">
              {checkedCo2e.toFixed(2)} <span className="text-xs font-medium">kg CO2e/day</span>
            </p>
            <p className="text-lg font-bold text-slate-800">
              {checkedPm25.toFixed(2)} <span className="text-xs font-medium">g PM2.5/day</span>
            </p>
          </div>
          <p className="mt-1 text-[11px] text-slate-600">
            Potential if all actions completed: up to{" "}
            {plan.totalDailyEmissionSavings.co2eKgPerDay.toFixed(2)} kg CO2e/day &amp;{" "}
            {plan.totalDailyEmissionSavings.pm25GramsPerDay.toFixed(2)} g PM2.5/day.
          </p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">
              Emissions vs. Personal Exposure
            </p>
            <p className="mt-0.5 leading-relaxed">
              {plan.totalDailyEmissionSavings.disclaimer}
            </p>
          </div>
        </div>
      </div>

      <ul className="mt-4 space-y-3">
        {swaps.map((swap) => {
          const isChecked = completedIds.includes(swap.id);
          const isExpanded = expandedFormulaIds.includes(swap.id);
          const formulaPanelId = `formula-panel-${swap.id}`;

          return (
            <li
              key={swap.id}
              className={`rounded-xl border p-4 transition-colors ${
                isChecked
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  aria-label={`Mark "${swap.title}" as completed today`}
                  onClick={() => toggleCompleted(swap.id)}
                  className="mt-0.5 shrink-0 text-emerald-700 hover:text-emerald-900"
                >
                  {isChecked ? (
                    <CheckCircle2 className="h-5 w-5 fill-emerald-700 text-white" aria-hidden="true" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{swap.title}</h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                      {swap.category}
                    </span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-slate-700">{swap.summary}</p>

                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-stone-50 p-2.5">
                      <span className="font-semibold text-slate-900">
                        Community Emission Reduction:{" "}
                      </span>
                      {swap.emissionReduction.applicable ? (
                        <span className="font-semibold text-emerald-800">
                          ~{swap.emissionReduction.co2eKgPerDay} kg CO2e/day &middot; ~
                          {swap.emissionReduction.pm25GramsPerDay} g PM2.5/day
                        </span>
                      ) : (
                        <span className="text-slate-600">0 g (timing/baseline action)</span>
                      )}
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {swap.emissionReduction.note}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-stone-50 p-2.5">
                      <span className="font-semibold text-slate-900">
                        Personal Exposure Impact:{" "}
                      </span>
                      <span className="font-medium text-slate-800">
                        {swap.personalExposureReduction.estimatedPercentRange}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {swap.personalExposureReduction.basis}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={formulaPanelId}
                      onClick={() => toggleFormula(swap.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      <span>Calculation &amp; Assumptions</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {isExpanded && (
                      <div
                        id={formulaPanelId}
                        className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700"
                      >
                        <p>
                          <strong className="text-slate-900">Formula: </strong>
                          <code>{swap.formula}</code>
                        </p>
                        <div>
                          <strong className="text-slate-900">Assumptions:</strong>
                          <ul className="mt-0.5 list-disc pl-4">
                            {swap.assumptions.map((assumption) => (
                              <li key={assumption}>{assumption}</li>
                            ))}
                          </ul>
                        </div>
                        <p>
                          <strong className="text-slate-900">Reference: </strong>
                          {swap.sourceReference}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
