import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classifyUsAqi, POLLUTANT_UNITS_NOTE, US_AQI_STANDARD_LABEL } from "@server/domain/aqi";
import { buildDeterministicPlan } from "@server/domain/fallbackPlan";
import { buildVentilationGuidance, findRelativelyLowerPollutionWindow } from "@server/domain/windows";
import type { AqiSnapshot, HouseholdProfile } from "@shared/schemas";
import { App } from "@/App";

function makeSnapshot(): AqiSnapshot {
  const hourlyForecast = [180, 165, 130, 120, 125, 170].map((usAqi, idx) => ({
    time: `2026-11-28T0${idx}:00`,
    usAqi,
    pm25: 75,
    pm10: 110,
    no2: 38,
    o3: 22,
    categoryId: classifyUsAqi(usAqi).id,
  }));
  const lowerPollutionWindow = findRelativelyLowerPollutionWindow(hourlyForecast, 3);
  return {
    aqiStandard: "US_EPA",
    standardLabel: US_AQI_STANDARD_LABEL,
    unitsNote: POLLUTANT_UNITS_NOTE,
    location: {
      name: "Milan",
      country: "Italy",
      latitude: 45.4642,
      longitude: 9.19,
      timezone: "Europe/Rome",
    },
    fetchedAt: new Date().toISOString(),
    currentUsAqi: 162,
    category: classifyUsAqi(162),
    dominantPollutant: "PM2.5 (Fine Particulate Matter)",
    pollutants: { pm25: 78, pm10: 115, no2: 44, so2: 8, o3: 24, co: 850 },
    hourlyForecast,
    lowerPollutionWindow,
    ventilationGuidance: buildVentilationGuidance(162, lowerPollutionWindow, true),
  };
}

describe("Accessibility checks (axe-core & keyboard/ARIA behavior)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("has zero automated axe-core violations across main workspace and open Assistant dialog", async () => {
    const user = userEvent.setup();
    const snapshot = makeSnapshot();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
          return { ok: true, json: async () => snapshot };
        }
        if (url.startsWith("/api/plan")) {
          const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
            aqiSnapshot: AqiSnapshot;
            householdProfile: HouseholdProfile;
          };
          return {
            ok: true,
            json: async () =>
              buildDeterministicPlan(parsedBody.aqiSnapshot, parsedBody.householdProfile),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const { container } = render(<App initialLocation={snapshot.location} />);

    // Wait for dashboard & plan to render
    expect(await screen.findAllByText("162")).toHaveLength(2);
    expect(await screen.findAllByText(/Daily Low-Emission & Protection Plan/i)).toHaveLength(2);

    // Switch chart to Accessible Table so table semantics are also audited
    const accessibleTableButton = await screen.findByRole(
      "button",
      { name: /Accessible Table/i },
      { timeout: 5000 }
    );

    await user.click(accessibleTableButton);
    expect(screen.getByRole("table")).toBeInTheDocument();

    const mainAudit = await axe.run(container, {
      rules: {
        // jsdom does not compute visual CSS colors reliably for automated contrast checks
        "color-contrast": { enabled: false },
      },
    });
    expect(
      mainAudit.violations.map((v) => ({
        id: v.id,
        help: v.help,
        targets: v.nodes.map((n) => n.target),
      }))
    ).toEqual([]);

    // Open Assistant dialog and verify keyboard Escape closes and restores focus
    const trigger = screen.getByRole("button", { name: /Ask SmogWise/i });
    await user.click(trigger);
    expect(
      await screen.findByRole("dialog", { name: /SmogWise Assistant/i })
    ).toBeInTheDocument();

    const dialogAudit = await axe.run(container, {
      rules: {
        "color-contrast": { enabled: false },
      },
    });
    expect(
      dialogAudit.violations.map((v) => ({
        id: v.id,
        help: v.help,
        targets: v.nodes.map((n) => n.target),
      }))
    ).toEqual([]);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /SmogWise Assistant/i })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
