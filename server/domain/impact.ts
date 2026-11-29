import type {
  AqiSnapshot,
  HouseholdProfile,
  SustainableSwap,
} from "../../shared/schemas.js";

/**
 * Documented emission factors used for transparent, deterministic calculations:
 * - Passenger car (average gasoline): 0.24 kg CO2e / km (US EPA GHG Emission Factors Hub / average light-duty vehicle ~404 g CO2/mile -> ~0.251 kg/km; conservative 0.24 kg/km used).
 * - Public transit bus/rail average per passenger-km: 0.089 kg CO2e / km (US EPA / DEFRA average transit intensity).
 * - Carpool (2-person occupancy): halves per-person vehicle CO2e (0.12 kg CO2e / km).
 * - Urban passenger car PM2.5 exhaust + brake/tire non-exhaust factor: 0.025 g PM2.5 / km (EMEP/EEA Air Pollutant Emission Inventory Guidebook urban passenger car tier).
 * - Residential wood/solid-fuel space heating vs electric heat pump: ~45 g PM2.5/day and ~4.2 kg CO2e/day reduction when shifting one evening wood-fire cycle (approx. 5 kg dry wood) to electric heat-pump heating (EPA Residential Wood Combustion AP-42 ~10-15 g PM2.5/kg wood burned, conservatively using 9 g/kg).
 * - Biomass/solid-fuel cooking vs electric/induction: ~18 g PM2.5/day & ~2.1 kg CO2e/day conservative daily household reduction when avoiding indoor solid-fuel cooking cycles (WHO Indoor Air Quality Guidelines / EPA cookstove factors).
 */
const CAR_CO2E_KG_PER_KM = 0.24;
const TRANSIT_CO2E_KG_PER_KM = 0.089;
const CAR_PM25_G_PER_KM = 0.025;
const TRANSIT_PM25_G_PER_PASSENGER_KM = 0.005;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateSustainableSwaps(
  profile: HouseholdProfile,
  snapshot: AqiSnapshot
): {
  swaps: SustainableSwap[];
  totalDailyEmissionSavings: {
    co2eKgPerDay: number;
    pm25GramsPerDay: number;
    disclaimer: string;
  };
} {
  const roundTripKm = profile.commuteDistanceKmOneWay * 2;
  const swaps: SustainableSwap[] = [];

  // 1. Commute swap (emission reduction + clear distinction from personal exposure)
  if (profile.commuteMode === "car_solo" && roundTripKm > 0) {
    const co2eSaved = round2(roundTripKm * (CAR_CO2E_KG_PER_KM - TRANSIT_CO2E_KG_PER_KM));
    const pm25Saved = round2(roundTripKm * (CAR_PM25_G_PER_KM - TRANSIT_PM25_G_PER_PASSENGER_KM));
    swaps.push({
      id: "swap_commute_transit",
      title: `Shift your ${roundTripKm} km round-trip car commute to public transit or carpool`,
      category: "commute",
      summary:
        "Reduces tailpipe and brake/tire particulate emissions in your neighborhood. Note: on high-smog days, wear a well-fitted N95/KN95 while waiting at stops.",
      emissionReduction: {
        co2eKgPerDay: co2eSaved,
        pm25GramsPerDay: pm25Saved,
        applicable: true,
        note: "Community tailpipe + road-wear emission reduction; separate from your personal inhaled exposure.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "0%–15% (varies by transit ventilation and mask fit)",
        basis:
          "Switching from driving does not automatically lower personal inhalation exposure during severe smog; wearing an N95/KN95 respirator and riding during the lower-pollution window drives personal protection.",
      },
      formula: `${roundTripKm} km × (${CAR_CO2E_KG_PER_KM} − ${TRANSIT_CO2E_KG_PER_KM}) kg CO2e/km = ${co2eSaved} kg CO2e/day; ${roundTripKm} km × (${CAR_PM25_G_PER_KM} − ${TRANSIT_PM25_G_PER_PASSENGER_KM}) g PM2.5/km = ${pm25Saved} g PM2.5/day`,
      assumptions: [
        `Assumes a ${profile.commuteDistanceKmOneWay} km one-way (${roundTripKm} km round-trip) daily commute.`,
        `Gasoline passenger vehicle factor: ${CAR_CO2E_KG_PER_KM} kg CO2e/km and ${CAR_PM25_G_PER_KM} g PM2.5/km (exhaust + brake/tire).`,
        `Average urban transit factor: ${TRANSIT_CO2E_KG_PER_KM} kg CO2e/passenger-km and ${TRANSIT_PM25_G_PER_PASSENGER_KM} g PM2.5/passenger-km.`,
      ],
      sourceReference:
        "US EPA GHG Emission Factors Hub (passenger vehicle & transit) and EMEP/EEA Air Pollutant Emission Inventory Guidebook.",
    });
  } else if (profile.commuteMode === "carpool" && roundTripKm > 0) {
    const co2eSaved = round2(roundTripKm * (CAR_CO2E_KG_PER_KM * 0.5 - TRANSIT_CO2E_KG_PER_KM));
    const pm25Saved = round2(roundTripKm * (CAR_PM25_G_PER_KM * 0.5 - TRANSIT_PM25_G_PER_PASSENGER_KM));
    swaps.push({
      id: "swap_carpool_transit",
      title: `Combine errands or shift ${roundTripKm} km carpool trips to transit where available`,
      category: "commute",
      summary:
        "Batching cold-start car trips prevents higher winter cold-engine NOx and particulate emissions.",
      emissionReduction: {
        co2eKgPerDay: Math.max(0, co2eSaved),
        pm25GramsPerDay: Math.max(0, pm25Saved),
        applicable: true,
        note: "Incremental community emission savings beyond 2-person carpooling.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "5%–15% via fewer cold-start idling minutes",
        basis: "Reducing time spent in congested traffic corridors lowers acute NO2 and ultrafine particle exposure.",
      },
      formula: `${roundTripKm} km × (0.12 − ${TRANSIT_CO2E_KG_PER_KM}) kg CO2e/km = ${Math.max(0, co2eSaved)} kg CO2e/day`,
      assumptions: [
        "Assumes 2-person carpool baseline vs. single-passenger public transit share.",
        "Cold-start winter trips produce disproportionately higher particulates in the first 3–5 minutes.",
      ],
      sourceReference: "US EPA GHG Emission Factors Hub & EMEP/EEA Cold-Start Methodology.",
    });
  } else {
    swaps.push({
      id: "swap_low_emission_commute_keep",
      title: "Maintain zero/low-tailpipe commuting and shift outdoor travel to lower-smog hours",
      category: "timing",
      summary:
        "Your current commute mode already avoids solo tailpipe emissions; optimizing trip timing lowers your personal inhaled dose.",
      emissionReduction: {
        co2eKgPerDay: 0,
        pm25GramsPerDay: 0,
        applicable: false,
        note: "Already on a low-emission or remote commute mode (0 additional commute emissions claimed).",
      },
      personalExposureReduction: {
        estimatedPercentRange: computeTimingExposureRange(snapshot),
        basis:
          "Compares forecasted US AQI during the lowest 3-hour window against the 24-hour peak hour, assuming identical trip duration and breathing rate.",
      },
      formula:
        "Relative exposure difference = (Peak 24h AQI − Best 3h window avg AQI) ÷ Peak 24h AQI",
      assumptions: [
        "Assumes outdoor travel duration and breathing rate are held constant between peak and off-peak hours.",
        "Forecasted hourly AQI is an outdoor ambient model estimate, not street-canyon hyperlocal data.",
      ],
      sourceReference: "Open-Meteo Hourly Air Quality Model & US EPA Exposure Activity Patterns.",
    });
  }

  // 2. Heating swap (wood/biomass/coal -> clean electric)
  if (
    profile.heatingSource === "wood_or_biomass" ||
    profile.heatingSource === "coal_or_kerosene"
  ) {
    const co2eSaved = 4.2;
    const pm25Saved = 45.0;
    swaps.push({
      id: "swap_clean_heating",
      title: "Replace solid-fuel / biomass space heating with electric heat or draft-sealing",
      category: "heating",
      summary:
        "Residential wood, coal, and kerosene burning is a top driver of winter inversion PM2.5 and degrades both neighborhood and indoor air.",
      emissionReduction: {
        co2eKgPerDay: co2eSaved,
        pm25GramsPerDay: pm25Saved,
        applicable: true,
        note: "Estimated community + immediate neighborhood PM2.5 emission reduction from skipping one 5 kg solid-fuel burn cycle.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "Substantial indoor particulate drop (unquantified without an indoor sensor)",
        basis:
          "Eliminating indoor solid-fuel combustion removes a direct indoor PM2.5 and CO source; exact indoor µg/m³ change cannot be measured without an indoor air monitor.",
      },
      formula: "5 kg dry residential fuel × 9 g PM2.5/kg = 45 g PM2.5/day; net fuel-switch delta ≈ 4.2 kg CO2e/day",
      assumptions: [
        "Assumes avoiding one evening burn cycle (~5 kg wood or equivalent solid fuel) using existing electric heating and weatherization.",
        "Grid electricity carbon intensity varies by region; local PM2.5 reduction near the home remains high regardless of grid mix.",
      ],
      sourceReference: "US EPA AP-42 Section 1.10 (Residential Wood Stoves) & WHO Household Energy Guidelines.",
    });
  } else {
    swaps.push({
      id: "swap_thermostat_weatherize",
      title: "Lower thermostat setback 1–2°C and seal window drafts during winter inversions",
      category: "heating",
      summary:
        "Reduces fuel combustion demand while simultaneously slowing outdoor smog infiltration indoors.",
      emissionReduction: {
        co2eKgPerDay: 1.1,
        pm25GramsPerDay: 0.08,
        applicable: true,
        note: "Conservative building-energy reduction estimate; exact savings depend on home insulation and heating fuel.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "10%–25% lower outdoor particle infiltration (qualitative range)",
        basis:
          "Weatherstripping gaps reduces air exchange rate during high-AQI outdoor spikes; actual indoor PM2.5 depends on building tightness and filtration.",
      },
      formula: "~10% space-heating energy reduction × ~11 kg CO2e/day winter gas baseline ≈ 1.1 kg CO2e/day",
      assumptions: [
        "Assumes ~5–10% heating energy savings from a 1.5°C setback and basic draft sealing in winter.",
        "No indoor sensor is connected, so indoor infiltration reduction is presented as a literature range rather than a measured value.",
      ],
      sourceReference: "US DOE Energy Saver Weatherization & ASHRAE Filtration Guidance.",
    });
  }

  // 3. Cooking / indoor source swap
  if (profile.cookingFuel === "biomass_or_solid") {
    swaps.push({
      id: "swap_clean_cooking",
      title: "Shift daily meals from solid/biomass fuel to electric kettle, rice cooker, or induction",
      category: "cooking",
      summary:
        "Eliminates acute indoor smoke peaks and reduces neighborhood winter particulate emissions.",
      emissionReduction: {
        co2eKgPerDay: 2.1,
        pm25GramsPerDay: 18.0,
        applicable: true,
        note: "Avoided residential solid-fuel cooking emissions.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "High indoor peak avoidance (unmeasured without indoor sensor)",
        basis:
          "Electric appliances avoid indoor combustion smoke during sealed-window winter days.",
      },
      formula: "2 kg solid cooking fuel × 9 g PM2.5/kg = 18 g PM2.5/day; ~2.1 kg CO2e/day net savings",
      assumptions: [
        "Assumes shifting 1–2 daily solid-fuel cooking sessions to electric countertop appliances.",
      ],
      sourceReference: "WHO Guidelines for Indoor Air Quality: Household Fuel Combustion.",
    });
  } else if (profile.cookingFuel === "gas_stove") {
    swaps.push({
      id: "swap_vented_electric_cooking",
      title: "Use electric kettle/microwave/induction for quick tasks and always run kitchen exhaust",
      category: "cooking",
      summary:
        "Gas burners release indoor NO2—critical to vent when outdoor smog keeps windows closed.",
      emissionReduction: {
        co2eKgPerDay: 0.35,
        pm25GramsPerDay: 0.02,
        applicable: true,
        note: "Small daily GHG savings; primary benefit is avoiding indoor NO2 accumulation.",
      },
      personalExposureReduction: {
        estimatedPercentRange: "30%–60% lower peak kitchen NO2 when exhaust hood is used",
        basis:
          "Published Lawrence Berkeley National Laboratory kitchen ventilation studies show active range hoods substantially reduce indoor NO2 peaks.",
      },
      formula: "Shifting ~1.5 kWh thermal gas cooking/day to electric/induction ≈ 0.35 kg CO2e/day",
      assumptions: [
        "Assumes ~0.2 m³ natural gas displaced per day; indoor NO2 reduction requires an externally vented hood or active filtration.",
      ],
      sourceReference: "US EPA Indoor NO2 Guidance & LBNL Residential Cooking Ventilation Studies.",
    });
  }

  // 4. Timing / personal exposure swap (always applicable when forecast has variation)
  const timingRange = computeTimingExposureRange(snapshot);
  if (profile.commuteMode === "car_solo" || profile.commuteMode === "carpool") {
    swaps.push({
      id: "swap_timing_exposure",
      title: "Schedule outdoor errands & school/exercise walks inside the lowest-pollution window",
      category: "timing",
      summary:
        snapshot.lowerPollutionWindow
          ? snapshot.lowerPollutionWindow.summary
          : "Use the 24-hour forecast chart to avoid morning and evening winter inversion peaks.",
      emissionReduction: {
        co2eKgPerDay: 0,
        pm25GramsPerDay: 0,
        applicable: false,
        note: "Timing adjustment lowers personal inhaled exposure without directly reducing vehicle emissions.",
      },
      personalExposureReduction: {
        estimatedPercentRange: timingRange,
        basis:
          "Derived directly from the difference between the 24h peak hourly US AQI and the lowest 3-hour window average in today's forecast.",
      },
      formula: "(24h Peak US AQI − Best 3h Window Avg US AQI) ÷ 24h Peak US AQI",
      assumptions: [
        "Assumes outdoor activity duration and exertion level remain the same.",
        "Even during the lowest-pollution window, protective masking applies if US AQI exceeds 100.",
      ],
      sourceReference: "Open-Meteo 24h Air Quality Forecast & US EPA Activity Guidance.",
    });
  }

  const totalCo2e = round2(
    swaps.reduce((sum, s) => sum + (s.emissionReduction.applicable ? s.emissionReduction.co2eKgPerDay : 0), 0)
  );
  const totalPm25 = round2(
    swaps.reduce((sum, s) => sum + (s.emissionReduction.applicable ? s.emissionReduction.pm25GramsPerDay : 0), 0)
  );

  return {
    swaps,
    totalDailyEmissionSavings: {
      co2eKgPerDay: totalCo2e,
      pm25GramsPerDay: totalPm25,
      disclaimer:
        "Estimated community emission reductions use conservative public emission factors and depend on your actual baseline fuel and distance. Personal exposure reductions are tracked separately and are not measured by an indoor sensor.",
    },
  };
}

function computeTimingExposureRange(snapshot: AqiSnapshot): string {
  const win = snapshot.lowerPollutionWindow;
  if (!win || win.peakUsAqi24h <= 0) {
    return "5%–15% typical daytime variation";
  }
  const diffPct = Math.round(((win.peakUsAqi24h - win.averageUsAqi) / win.peakUsAqi24h) * 100);
  const clamped = Math.max(0, Math.min(80, diffPct));
  if (clamped <= 5) {
    return "0%–5% (pollution remains relatively flat across 24h)";
  }
  const low = Math.max(5, clamped - 5);
  return `~${low}%–${clamped}% lower ambient AQI exposure vs. 24h peak hour`;
}
