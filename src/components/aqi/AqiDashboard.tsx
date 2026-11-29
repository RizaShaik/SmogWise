import { AlertCircle, Clock, Database, ListChecks, MapPinOff, RefreshCw } from "lucide-react";
import type { AqiSnapshot, LocationPoint } from "@shared/schemas";
import { AQI_CATEGORY_STYLES } from "../../utils/aqiTheme";
import { formatLocationLabel, formatTimestamp, isSnapshotStale } from "../../utils/formatters";
import { CategoryBadge } from "../common/CategoryBadge";

interface AqiDashboardProps {
  selectedLocation: LocationPoint | null;
  snapshot: AqiSnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface PollutantItem {
  label: string;
  formula: string;
  value: number | null;
  description: string;
}

export function AqiDashboard({
  selectedLocation,
  snapshot,
  loading,
  error,
  onRetry,
}: AqiDashboardProps) {
  if (!selectedLocation) {
    return (
      <section
        id="aqi-dashboard"
        aria-labelledby="aqi-dashboard-heading"
        className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm"
      >
        <MapPinOff className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
        <h1 id="aqi-dashboard-heading" className="mt-3 text-lg font-bold text-slate-900">
          Select a Location to View Live Air Quality
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          Search for a city, use browser geolocation, or pick a winter-smog preset above to load
          live US EPA AQI readings, 24-hour forecasts, and tailored family guidance.
        </p>
      </section>
    );
  }

  if (loading && !snapshot) {
    return (
      <section
        id="aqi-dashboard"
        aria-busy="true"
        aria-label="Loading live air quality readings"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="animate-pulse space-y-4">
          <div className="h-5 w-48 rounded bg-slate-200" />
          <div className="h-16 w-64 rounded bg-slate-200" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-20 rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (error && !snapshot) {
    return (
      <section
        id="aqi-dashboard"
        role="alert"
        className="rounded-2xl border border-red-200 bg-red-50 p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <div className="flex-1">
            <h1 className="text-base font-bold text-red-900">
              Unable to Load Air Quality Data
            </h1>
            <p className="mt-1 text-sm text-red-800">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!snapshot) return null;

  const stale = isSnapshotStale(snapshot.fetchedAt);
  const categoryStyle = AQI_CATEGORY_STYLES[snapshot.category.id];
  const pollutants: PollutantItem[] = [
    { label: "PM2.5", formula: "Fine Particles", value: snapshot.pollutants.pm25, description: "Penetrates deep into lungs" },
    { label: "PM10", formula: "Coarse Dust", value: snapshot.pollutants.pm10, description: "Road dust & smoke" },
    { label: "NO2", formula: "Nitrogen Dioxide", value: snapshot.pollutants.no2, description: "Traffic & combustion gas" },
    { label: "O3", formula: "Ground Ozone", value: snapshot.pollutants.o3, description: "Photochemical oxidant" },
    { label: "SO2", formula: "Sulfur Dioxide", value: snapshot.pollutants.so2, description: "Coal/heavy fuel emission" },
    { label: "CO", formula: "Carbon Monoxide", value: snapshot.pollutants.co, description: "Incomplete combustion" },
  ];

  return (
    <section
      id="aqi-dashboard"
      aria-labelledby="aqi-dashboard-heading"
      className="space-y-4"
    >
      <div className="sr-only" aria-live="polite">
        {`Air quality for ${snapshot.location.name}: US EPA AQI ${snapshot.currentUsAqi}, ${snapshot.category.label}.`}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <span>Refresh failed ({error}). Showing previously loaded readings below.</span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
          >
            Retry
          </button>
        </div>
      )}

      {stale && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Readings are over 2 hours old ({formatTimestamp(snapshot.fetchedAt)}). Refresh for the latest conditions.
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-amber-800 px-3 py-1 font-semibold text-white hover:bg-amber-900"
          >
            Refresh Now
          </button>
        </div>
      )}

      <div className={`rounded-2xl border bg-white p-5 shadow-sm sm:p-6 ${categoryStyle.panelClass}`}>
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 font-semibold text-slate-800 ring-1 ring-slate-200">
                <Database className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                {snapshot.standardLabel}
              </span>
              <span>Source: Open-Meteo Air Quality Model</span>
              <span>&middot;</span>
              <span>Updated {formatTimestamp(snapshot.fetchedAt)}</span>
            </div>

            <h1
              id="aqi-dashboard-heading"
              className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              {formatLocationLabel(snapshot.location)}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-extrabold tracking-tight text-slate-900">
                  {snapshot.currentUsAqi}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  US AQI
                </span>
              </div>
              <CategoryBadge category={snapshot.category} />
            </div>
          </div>

          <div className="max-w-md space-y-2 rounded-xl border border-slate-200/80 bg-white/90 p-4 text-sm">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Dominant Pollutant (Derived Benchmark)
              </span>
              <p className="font-semibold text-slate-900">{snapshot.dominantPollutant}</p>
            </div>
            <p className="text-xs leading-relaxed text-slate-700">
              <strong>General public:</strong> {snapshot.category.generalAdvice}
            </p>
            <p className="text-xs leading-relaxed text-slate-700">
              <strong>Sensitive groups:</strong> {snapshot.category.sensitiveGroupAdvice}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Actual Upstream Pollutant Readings (µg/m³)
            </h2>
            <span className="text-xs text-slate-500">{snapshot.unitsNote}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {pollutants.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200 bg-white p-3"
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-slate-800">{item.label}</span>
                  <span className="text-[11px] text-slate-500">µg/m³</span>
                </div>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {item.value !== null ? item.value.toFixed(1) : "N/A"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">{item.formula}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-slate-200/80 bg-white/90 p-4">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">Recommended actions now</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Based on outdoor US EPA AQI {snapshot.currentUsAqi} ({snapshot.category.label}) and
            derived ventilation guidance. These are general environmental tips, not medical advice.
          </p>
          <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-800">
            {snapshot.ventilationGuidance.recommendedActions.map((action) => (
              <li key={action} className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-700" aria-hidden="true" />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
