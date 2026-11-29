import { useCallback, useEffect, useRef, useState } from "react";
import {
  HouseholdProfileSchema,
  LocationPointSchema,
  type AqiSnapshot,
  type HouseholdProfile,
  type LocationPoint,
  type PlanResponse,
} from "@shared/schemas";
import {
  ApiClientError,
  fetchAqiApi,
  fetchHealthApi,
  generatePlanApi,
  type HealthResponse,
} from "../services/apiClient";
import { PRESET_LOCATIONS } from "../utils/aqiTheme";
import { useLocalStorage } from "./useLocalStorage";

const DEFAULT_PROFILE: HouseholdProfile = HouseholdProfileSchema.parse({});

function validateStoredLocation(raw: unknown): LocationPoint | null {
  if (raw === null) return null;
  const parsed = LocationPointSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function validateStoredProfile(raw: unknown): HouseholdProfile | null {
  const parsed = HouseholdProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function useSmogWiseData(initialLocation?: LocationPoint | null) {
  const [selectedLocation, setSelectedLocation] = useLocalStorage<LocationPoint | null>(
    "smogwise:location",
    initialLocation !== undefined ? initialLocation : PRESET_LOCATIONS[0] ?? null,
    validateStoredLocation
  );
  const [profile, setProfile] = useLocalStorage<HouseholdProfile>(
    "smogwise:profile",
    DEFAULT_PROFILE,
    validateStoredProfile
  );

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [aqiSnapshot, setAqiSnapshot] = useState<AqiSnapshot | null>(null);
  const [aqiLoading, setAqiLoading] = useState(false);
  const [aqiError, setAqiError] = useState<string | null>(null);

  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planStale, setPlanStale] = useState(false);

  const aqiAbortRef = useRef<AbortController | null>(null);
  const planAbortRef = useRef<AbortController | null>(null);
  const lastPurifierRef = useRef<boolean>(profile.hasAirPurifier);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealthApi(controller.signal)
      .then(setHealth)
      .catch(() => {
        // Non-blocking health check
      });
    return () => controller.abort();
  }, []);

  const loadPlan = useCallback(
    async (snapshot: AqiSnapshot, householdProfile: HouseholdProfile) => {
      planAbortRef.current?.abort();
      const controller = new AbortController();
      planAbortRef.current = controller;

      setPlanLoading(true);
      setPlanError(null);

      try {
        const result = await generatePlanApi(
          { aqiSnapshot: snapshot, householdProfile },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setPlan(result);
          setPlanStale(false);
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        const msg =
          error instanceof ApiClientError
            ? error.message
            : "Unable to generate personalized plan right now.";
        setPlanError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setPlanLoading(false);
        }
      }
    },
    []
  );

  const loadAqi = useCallback(
    async (location: LocationPoint, hasAirPurifier: boolean, currentProfile: HouseholdProfile) => {
      aqiAbortRef.current?.abort();
      const controller = new AbortController();
      aqiAbortRef.current = controller;

      setAqiLoading(true);
      setAqiError(null);

      try {
        const snapshot = await fetchAqiApi(location, hasAirPurifier, controller.signal);
        if (!controller.signal.aborted) {
          setAqiSnapshot(snapshot);
          void loadPlan(snapshot, currentProfile);
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        const msg =
          error instanceof ApiClientError
            ? error.message
            : "Unable to fetch live air quality data.";
        setAqiError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setAqiLoading(false);
        }
      }
    },
    [loadPlan]
  );

  useEffect(() => {
    if (!selectedLocation) {
      aqiAbortRef.current?.abort();
      planAbortRef.current?.abort();
      setAqiSnapshot(null);
      setPlan(null);
      setAqiError(null);
      setPlanError(null);
      return;
    }

    void loadAqi(selectedLocation, profile.hasAirPurifier, profile);
    return () => {
      aqiAbortRef.current?.abort();
      planAbortRef.current?.abort();
    };
    // Intentionally trigger live AQI fetch on location changes; profile edits mark plan stale until regenerated
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation]);

  const updateProfile = useCallback(
    (nextProfile: HouseholdProfile) => {
      const purifierChanged = nextProfile.hasAirPurifier !== profile.hasAirPurifier;
      setProfile(nextProfile);
      if (purifierChanged && selectedLocation) {
        lastPurifierRef.current = nextProfile.hasAirPurifier;
        void loadAqi(selectedLocation, nextProfile.hasAirPurifier, nextProfile);
        return;
      }
      setPlanStale(true);
    },
    [loadAqi, profile.hasAirPurifier, selectedLocation, setProfile]
  );

  const refreshAqi = useCallback(() => {
    if (!selectedLocation) return;
    void loadAqi(selectedLocation, profile.hasAirPurifier, profile);
  }, [loadAqi, profile, selectedLocation]);

  const regeneratePlan = useCallback(() => {
    if (!aqiSnapshot || !selectedLocation) return;
    if (lastPurifierRef.current !== profile.hasAirPurifier) {
      lastPurifierRef.current = profile.hasAirPurifier;
      void loadAqi(selectedLocation, profile.hasAirPurifier, profile);
      return;
    }
    void loadPlan(aqiSnapshot, profile);
  }, [aqiSnapshot, loadAqi, loadPlan, profile, selectedLocation]);

  return {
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
  };
}
