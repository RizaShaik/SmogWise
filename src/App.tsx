import { lazy, Suspense, useRef, useState } from "react";
import type { LocationPoint } from "@shared/schemas";
import { AqiDashboard } from "./components/aqi/AqiDashboard";
import { LocationSelector } from "./components/aqi/LocationSelector";
import { IndoorAdvisorSection } from "./components/indoor/IndoorAdvisorSection";
import { AppShell } from "./components/layout/AppShell";
import { SectionSkeleton } from "./components/common/SectionSkeleton";
import { TodayOverview } from "./components/overview/TodayOverview";
import { RoutinePlannerSection } from "./components/planner/RoutinePlannerSection";
import { useSmogWiseData } from "./hooks/useSmogWiseData";

// Lazy-load chart-heavy and on-demand-only sections to reduce initial bundle size.
// ForecastSection pulls in all of Recharts (~300 kB); only load when AQI data arrives.
const ForecastSection = lazy(() =>
  import("./components/aqi/ForecastSection").then((m) => ({ default: m.ForecastSection }))
);
// AssistantDrawer is only rendered when the user opens the assistant.
const AssistantDrawer = lazy(() =>
  import("./components/assistant/AssistantDrawer").then((m) => ({ default: m.AssistantDrawer }))
);
// SustainableImpactSection is below the fold and shown only after plan loads.
const SustainableImpactSection = lazy(() =>
  import("./components/impact/SustainableImpactSection").then((m) => ({
    default: m.SustainableImpactSection,
  }))
);

interface AppProps {
  initialLocation?: LocationPoint | null;
}

export function App({ initialLocation }: AppProps) {
  const {
    health,
    selectedLocation,
    setSelectedLocation,
    profile,
    updateProfile,
    aqiSnapshot,
    aqiLoading,
    aqiError,
    refreshAqi,
    plan,
    planLoading,
    planError,
    planStale,
    regeneratePlan,
  } = useSmogWiseData(initialLocation);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistantTriggerRef = useRef<HTMLButtonElement>(null);
  // Keep AssistantDrawer mounted once first opened so conversation history is
  // preserved across open/close cycles. The drawer handles its own visibility.
  const assistantEverOpened = useRef(false);
  if (assistantOpen) assistantEverOpened.current = true;

  return (
    <>
      <AppShell
        aqiSnapshot={aqiSnapshot}
        aqiLoading={aqiLoading}
        onRefreshAqi={refreshAqi}
        onOpenAssistant={() => setAssistantOpen(true)}
        assistantTriggerRef={assistantTriggerRef}
      >
        <LocationSelector
          selectedLocation={selectedLocation}
          onSelectLocation={setSelectedLocation}
        />

        <TodayOverview snapshot={aqiSnapshot} plan={plan} planLoading={planLoading} />

        <AqiDashboard
          selectedLocation={selectedLocation}
          snapshot={aqiSnapshot}
          loading={aqiLoading}
          error={aqiError}
          onRetry={refreshAqi}
        />

        <Suspense fallback={<SectionSkeleton heightClass="h-72" />}>
          <ForecastSection snapshot={aqiSnapshot} />
        </Suspense>

        <RoutinePlannerSection
          snapshot={aqiSnapshot}
          profile={profile}
          onUpdateProfile={updateProfile}
          plan={plan}
          planLoading={planLoading}
          planError={planError}
          planStale={planStale}
          onRegeneratePlan={regeneratePlan}
        />

        <IndoorAdvisorSection
          snapshot={aqiSnapshot}
          profile={profile}
          plan={plan}
        />

        <Suspense fallback={<SectionSkeleton heightClass="h-48" />}>
          <SustainableImpactSection plan={plan} planLoading={planLoading} />
        </Suspense>
      </AppShell>

      {assistantEverOpened.current && (
        <Suspense fallback={null}>
          <AssistantDrawer
            open={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            triggerRef={assistantTriggerRef}
            snapshot={aqiSnapshot}
            profile={profile}
            geminiConfigured={health?.geminiConfigured}
          />
        </Suspense>
      )}
    </>
  );
}
