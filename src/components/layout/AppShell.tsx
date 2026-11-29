import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  CalendarClock,
  CalendarDays,
  Home,
  Leaf,
  Menu,
  MessageSquareText,
  RefreshCw,
  TrendingUp,
  Wind,
  X,
} from "lucide-react";
import type { AqiSnapshot } from "@shared/schemas";
import { formatLocationLabel, formatTimestamp, isSnapshotStale } from "../../utils/formatters";
import { CategoryBadge } from "../common/CategoryBadge";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: "overview" | "dashboard" | "forecast" | "routine" | "indoor" | "impact";
}

const NAV_ITEMS: NavItem[] = [
  { id: "today-overview", label: "Today", href: "#today-overview", icon: "overview" },
  { id: "aqi-dashboard", label: "Live AQI", href: "#aqi-dashboard", icon: "dashboard" },
  { id: "forecast-section", label: "24-Hour Forecast", href: "#forecast-section", icon: "forecast" },
  { id: "routine-section", label: "Daily Routine", href: "#routine-section", icon: "routine" },
  { id: "indoor-section", label: "Indoor Air Advisor", href: "#indoor-section", icon: "indoor" },
  { id: "impact-section", label: "Sustainable Impact", href: "#impact-section", icon: "impact" },
];

function NavIcon({ icon }: { icon: NavItem["icon"] }) {
  const cls = "h-4 w-4 shrink-0";
  switch (icon) {
    case "overview":
      return <CalendarDays className={cls} aria-hidden="true" />;
    case "dashboard":
      return <Activity className={cls} aria-hidden="true" />;
    case "forecast":
      return <TrendingUp className={cls} aria-hidden="true" />;
    case "routine":
      return <CalendarClock className={cls} aria-hidden="true" />;
    case "indoor":
      return <Home className={cls} aria-hidden="true" />;
    case "impact":
      return <Leaf className={cls} aria-hidden="true" />;
  }
}

interface AppShellProps {
  aqiSnapshot: AqiSnapshot | null;
  aqiLoading: boolean;
  onRefreshAqi: () => void;
  onOpenAssistant: () => void;
  assistantTriggerRef: React.RefObject<HTMLButtonElement>;
  children: ReactNode;
}

export function AppShell({
  aqiSnapshot,
  aqiLoading,
  onRefreshAqi,
  onOpenAssistant,
  assistantTriggerRef,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("aqi-dashboard");

  useEffect(() => {
    const sectionIds = NAV_ITEMS.map((item) => item.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const nextId = visible[0]?.target.id;
        if (nextId) {
          setActiveNav(nextId);
        }
      },
      { rootMargin: "-18% 0px -62% 0px", threshold: [0.1, 0.25, 0.5] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [aqiSnapshot]);

  const stale = aqiSnapshot ? isSnapshotStale(aqiSnapshot.fetchedAt) : false;

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
                <Wind className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="block text-lg font-bold tracking-tight text-slate-900">
                  SmogWise
                </span>
                <span className="hidden text-xs text-slate-600 sm:block">
                  Winter Smog &amp; Urban Air Intelligence
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {aqiSnapshot && (
              <div className="hidden items-center gap-2 md:flex">
                <span className="text-xs font-medium text-slate-600">
                  {formatLocationLabel(aqiSnapshot.location)}
                </span>
                <CategoryBadge category={aqiSnapshot.category} size="sm" />
                <span
                  className={`text-xs ${stale ? "font-semibold text-amber-800" : "text-slate-500"}`}
                >
                  Updated {formatTimestamp(aqiSnapshot.fetchedAt)}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onRefreshAqi}
              disabled={!aqiSnapshot || aqiLoading}
              aria-label="Refresh air quality readings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${aqiLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              ref={assistantTriggerRef}
              type="button"
              onClick={onOpenAssistant}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 sm:text-sm"
            >
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
              <span>Ask SmogWise</span>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Mobile section navigation"
            className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
          >
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${
                      activeNav === item.id
                        ? "bg-emerald-50 text-emerald-900"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <NavIcon icon={item.icon} />
                    <span>{item.label}</span>
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAssistant();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>AI Assistant</span>
                </button>
              </li>
            </ul>
          </nav>
        )}
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:gap-8">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav
            aria-label="Primary section navigation"
            className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
          >
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Sections
            </p>
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={item.href}
                      aria-current={isActive ? "location" : undefined}
                      onClick={() => setActiveNav(item.id)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-emerald-50 text-emerald-900"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <NavIcon icon={item.icon} />
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onOpenAssistant}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                <span>SmogWise Assistant</span>
              </button>
            </div>
          </nav>
        </aside>

        <main id="main-content" className="min-w-0 flex-1 space-y-6">
          {children}

          <footer className="rounded-2xl border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-600 shadow-sm">
            <p className="font-semibold text-slate-800">
              Data Standards &amp; Health Disclaimer
            </p>
            <p className="mt-1">
              Air quality readings and 24-hour forecasts follow the{" "}
              <strong>US EPA AQI (0–500)</strong> scale using upstream data from Open-Meteo Air
              Quality &amp; Geocoding APIs. Pollutant concentrations are reported in{" "}
              <code>µg/m³</code>. Indoor ventilation advice is derived from outdoor conditions
              because no indoor sensor is connected.
            </p>
            <p className="mt-1.5">
              SmogWise provides general environmental guidance, not medical diagnosis or emergency
              care. Seek professional medical attention for acute respiratory or cardiac symptoms.
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
