import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classifyUsAqi, POLLUTANT_UNITS_NOTE, US_AQI_STANDARD_LABEL } from "@server/domain/aqi";
import { buildDeterministicPlan } from "@server/domain/fallbackPlan";
import { buildVentilationGuidance, findRelativelyLowerPollutionWindow } from "@server/domain/windows";
import type { AqiSnapshot, HouseholdProfile } from "@shared/schemas";
import { getTodayStorageKey } from "@/utils/formatters";
import { App } from "@/App";

function makeSnapshot(city = "Lahore", currentUsAqi = 178): AqiSnapshot {
  const hourlyForecast = [190, 180, 140, 128, 132, 175].map((usAqi, idx) => ({
    time: `2026-11-28T0${idx}:00`,
    usAqi,
    pm25: Math.round(usAqi * 0.55),
    pm10: Math.round(usAqi * 0.85),
    no2: 40,
    o3: 24,
    categoryId: classifyUsAqi(usAqi).id,
  }));
  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  return {
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      name: city,
      country: city === "Salt Lake City" ? "United States" : "Pakistan",
      latitude: city === "Salt Lake City" ? 40.7608 : 31.5497,
      longitude: city === "Salt Lake City" ? -111.891 : 74.3436,
      timezone: "auto",
    },
    fetchedAt: new Date().toISOString(),
    currentUsAqi,
    category: classifyUsAqi(currentUsAqi),
    dominantPollutant: "PM2.5 (Fine Particulate Matter)",
    pollutants: { pm25: 96.2, pm10: 142.0, no2: 42.5, so2: 11.0, o3: 22.0, co: 1100.0 },
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance: buildVentilationGuidance(currentUsAqi, lowerPollutionWindow, false),
  };
}

function makePlan(snapshot: AqiSnapshot, profile: HouseholdProfile) {
  return {
    ...buildDeterministicPlan(snapshot, profile),
    generatedBy: "gemini" as const,
  };
}

describe("SmogWise Frontend Integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders empty state when no location is selected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: "ok",
          timestamp: new Date().toISOString(),
          aqiStandard: "US_EPA",
          geminiConfigured: true,
        }),
      })
    );

    render(<App initialLocation={null} />);

    expect(
      await screen.findByText(/Select a Location to View Live Air Quality/i)
    ).toBeInTheDocument();
  });

  it("loads live AQI dashboard, forecast table toggle, routine, checklist, and chat assistant", async () => {
    const user = userEvent.setup();
    const lahoreSnapshot = makeSnapshot("Lahore", 178);
    const slcSnapshot = makeSnapshot("Salt Lake City", 64);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/health")) {
        return {
          ok: true,
          json: async () => ({
            status: "ok",
            timestamp: new Date().toISOString(),
            aqiStandard: "US_EPA",
            geminiConfigured: true,
          }),
        };
      }
      if (url.startsWith("/api/geocode")) {
        return {
          ok: true,
          json: async () => ({
            results: [slcSnapshot.location],
          }),
        };
      }
      if (url.startsWith("/api/aqi")) {
        const snap = url.includes("Salt+Lake+City") ? slcSnapshot : lahoreSnapshot;
        return { ok: true, json: async () => snap };
      }
      if (url.startsWith("/api/plan")) {
        const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
          aqiSnapshot: AqiSnapshot;
          householdProfile: HouseholdProfile;
        };
        return {
          ok: true,
          json: async () => makePlan(parsedBody.aqiSnapshot, parsedBody.householdProfile),
        };
      }
      if (url.startsWith("/api/chat")) {
        return {
          ok: true,
          json: async () => ({
            reply: "At US EPA AQI 64, brief airing during the lower-pollution window is best.",
            generatedBy: "gemini",
            aqiStandard: "US_EPA",
            referencedUsAqi: 64,
            medicalDisclaimer: "Not medical advice.",
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ error: { message: "Not found" } }) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    // Dashboard displays US EPA AQI and no-indoor-sensor disclaimer
    expect(await screen.findAllByText("178")).toHaveLength(2);
    expect(screen.getAllByText(/US EPA AQI/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/No indoor air quality sensor is connected/i)
    ).toBeInTheDocument();

    // Forecast accessible table toggle
    // Wait for the lazy-loaded forecast section
    const accessibleTableButton = await screen.findByRole(
      "button",
      { name: /Accessible Table/i },
      { timeout: 5000 }
    );

    await user.click(accessibleTableButton);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByText(/Lower-pollution window/i).length).toBeGreaterThan(0);

    // Location search switches to Salt Lake City
    const searchInput = screen.getByLabelText(/Search city or region/i);
    await user.type(searchInput, "Salt Lake");
    await user.click(screen.getByRole("button", { name: /^Search$/i }));
    const resultsList = await screen.findByRole("list", { name: /City search results/i });
    const resultBtn = within(resultsList).getByRole("button", { name: /Salt Lake City/i });
    await user.click(resultBtn);

    expect(await screen.findAllByText("64")).toHaveLength(2);

    // Household profile edit marks plan stale & Update Routine regenerates
    await user.click(screen.getByLabelText(/Children/i));
    expect(screen.getByText(/Preferences changed/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Update Routine/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Preferences changed/i)).not.toBeInTheDocument();
    });

    // Explainable calculation drawer & checklist progress
    const calcButtons = screen.getAllByRole("button", { name: /Calculation & Assumptions/i });
    await user.click(calcButtons[0]!);
    expect(screen.getByText(/Formula:/i)).toBeInTheDocument();

    const checkboxes = screen.getAllByRole("checkbox", { name: /Mark .* completed today/i });
    await user.click(checkboxes[0]!);
    expect(screen.getByText(/Today's Checked Progress: 1 \//i)).toBeInTheDocument();

    // Open Gemini assistant drawer & ask starter prompt
    await user.click(screen.getByRole("button", { name: /Ask SmogWise/i }));
    expect(
      await screen.findByRole("dialog", { name: /SmogWise Assistant/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /How should I plan my day today\?/i }));
    expect(
      await screen.findByText(/At US EPA AQI 64, brief airing during the lower-pollution window/i)
    ).toBeInTheDocument();

    // Reset conversation clears turns
    await user.click(screen.getByRole("button", { name: /Reset conversation/i }));
    expect(
      screen.queryByText(/At US EPA AQI 64, brief airing during the lower-pollution window/i)
    ).not.toBeInTheDocument();
  });

  it("handles AQI fetch errors with retry and planner errors gracefully", async () => {
    const user = userEvent.setup();
    const lahoreSnapshot = makeSnapshot("Lahore", 178);
    let aqiAttempt = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/health")) {
        return {
          ok: true,
          json: async () => ({
            status: "ok",
            timestamp: new Date().toISOString(),
            aqiStandard: "US_EPA",
            geminiConfigured: false,
          }),
        };
      }
      if (url.startsWith("/api/aqi")) {
        aqiAttempt += 1;
        if (aqiAttempt === 1) {
          return {
            ok: false,
            status: 502,
            json: async () => ({ error: { code: "UPSTREAM_HTTP_ERROR", message: "Open-Meteo unavailable" } }),
          };
        }
        return { ok: true, json: async () => lahoreSnapshot };
      }
      if (url.startsWith("/api/plan")) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ error: { code: "PLAN_ERROR", message: "Planner temporarily unavailable" } }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByText(/Unable to Load Air Quality Data/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Retry/i }));

    expect(await screen.findAllByText("178")).toHaveLength(2);
    expect(await screen.findByText(/Planner temporarily unavailable/i)).toBeInTheDocument();
  });

  it("displays stale-data warning for old snapshots, recovers from corrupted localStorage, and uses local calendar date keys", async () => {
    window.localStorage.setItem("smogwise:profile", "{corrupted-json");
    window.localStorage.setItem("smogwise:location", JSON.stringify({ invalid: true }));

    const staleSnapshot = makeSnapshot("Lahore", 145);
    staleSnapshot.fetchedAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/health")) {
          return {
            ok: true,
            json: async () => ({
              status: "ok",
              timestamp: new Date().toISOString(),
              aqiStandard: "US_EPA",
              geminiConfigured: true,
            }),
          };
        }
        if (url.startsWith("/api/aqi")) {
          return { ok: true, json: async () => staleSnapshot };
        }
        if (url.startsWith("/api/plan")) {
          return {
            ok: true,
            json: async () => makePlan(staleSnapshot, {
              sensitiveGroups: [],
              commuteMode: "car_solo",
              commuteDistanceKmOneWay: 10,
              heatingSource: "gas_furnace",
              cookingFuel: "gas_stove",
              hasAirPurifier: false,
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    render(<App />);

    expect(await screen.findAllByText("145")).toHaveLength(2);
    expect(screen.getByText(/Readings are over 2 hours old/i)).toBeInTheDocument();

    const key = getTodayStorageKey(new Date(2026, 10, 28, 23, 55));
    expect(key).toBe("2026-11-28");
  });
});
