import { useState } from "react";
import { BarChart3, Clock, Table2 } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AqiSnapshot } from "@shared/schemas";
import { classifyUsAqi } from "@server/domain/aqi";
import { formatHourFull, formatHourShort } from "../../utils/formatters";
import { CategoryBadge } from "../common/CategoryBadge";

interface ForecastSectionProps {
  snapshot: AqiSnapshot | null;
}

export function ForecastSection({ snapshot }: ForecastSectionProps) {
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");

  if (!snapshot) {
    return null;
  }

  const chartData = snapshot.hourlyForecast.map((point) => ({
    ...point,
    hourLabel: formatHourShort(point.time),
    fullHour: formatHourFull(point.time),
    categoryLabel: classifyUsAqi(point.usAqi).label,
  }));

  const lowerWin = snapshot.lowerPollutionWindow;
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isInLowerWindow = (time: string) =>
    Boolean(lowerWin && time >= lowerWin.startTime && time <= lowerWin.endTime);

  return (
    <section
      id="forecast-section"
      aria-labelledby="forecast-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 id="forecast-heading" className="text-lg font-bold text-slate-900">
            24-Hour US EPA AQI Forecast
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Hourly ambient forecast for {snapshot.location.name} ({snapshot.location.timezone}).
            Highlighted periods show <strong>relatively lower-pollution hours</strong> from the
            existing forecast model. They are estimates, not a guarantee of safe outdoor air.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            aria-pressed={viewMode === "chart"}
            onClick={() => setViewMode("chart")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === "chart"
                ? "bg-white text-emerald-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chart</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode("table")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === "table"
                ? "bg-white text-emerald-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Accessible Table</span>
          </button>
        </div>
      </div>

      {lowerWin && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Derived Relatively Lower-Pollution Window: {formatHourFull(lowerWin.startTime)} –{" "}
              {formatHourFull(lowerWin.endTime)}
            </p>
            <p className="mt-0.5 text-emerald-900">{lowerWin.summary}</p>
          </div>
        </div>
      )}

      {viewMode === "chart" ? (
        <div
          className="mt-4 h-72 w-full"
          role="img"
          aria-label={`24-hour US EPA AQI forecast chart for ${snapshot.location.name}. ${lowerWin ? lowerWin.summary : ""}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
              <defs>
                <linearGradient id="aqiGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#047857" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#047857" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="time"
                tickFormatter={formatHourShort}
                tick={{ fontSize: 11, fill: "#475569" }}
                interval={2}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#475569" }}
                domain={[0, (dataMax: number) => Math.max(160, Math.ceil(dataMax / 50) * 50)]}
              />
              <Tooltip
                formatter={(value: number) => [`US AQI ${value}`, "Forecast"]}
                labelFormatter={(label: string) => `Hour: ${formatHourFull(String(label))}`}
                contentStyle={{
                  borderRadius: "0.75rem",
                  borderColor: "#cbd5e1",
                  fontSize: "12px",
                }}
              />
              {lowerWin && (
                <ReferenceArea
                  x1={lowerWin.startTime}
                  x2={lowerWin.endTime}
                  fill="#10b981"
                  fillOpacity={0.14}
                  stroke="#059669"
                  strokeOpacity={0.4}
                />
              )}
              <ReferenceLine
                y={100}
                stroke="#a16207"
                strokeDasharray="4 4"
                label={{ value: "Moderate (100)", position: "insideTopRight", fontSize: 10, fill: "#854d0e" }}
              />
              <ReferenceLine
                y={150}
                stroke="#b91c1c"
                strokeDasharray="4 4"
                label={{ value: "Unhealthy (150)", position: "insideTopRight", fontSize: 10, fill: "#991b1b" }}
              />
              <Area
                type="monotone"
                dataKey="usAqi"
                stroke="#047857"
                strokeWidth={2.5}
                fill="url(#aqiGradient)"
                isAnimationActive={!prefersReducedMotion}
                name="US EPA AQI"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <caption className="sr-only">
              24-hour US EPA AQI and pollutant forecast for {snapshot.location.name}
            </caption>
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-semibold">Hour</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">US AQI</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Category</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">PM2.5 (µg/m³)</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">NO2 (µg/m³)</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Relative Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {chartData.map((row) => (
                <tr key={row.time} className={isInLowerWindow(row.time) ? "bg-emerald-50/50" : ""}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">
                    {row.fullHour}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-bold text-slate-900">
                    {row.usAqi}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <CategoryBadge category={classifyUsAqi(row.usAqi)} size="sm" />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.pm25 !== null ? row.pm25.toFixed(1) : "N/A"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.no2 !== null ? row.no2.toFixed(1) : "N/A"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {isInLowerWindow(row.time) ? "Lower-pollution window" : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
