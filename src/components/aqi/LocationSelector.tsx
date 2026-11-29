import { useEffect, useRef, useState, type FormEvent } from "react";
import { Compass, MapPin, Search, X } from "lucide-react";
import type { LocationPoint } from "@shared/schemas";
import { ApiClientError, searchLocationsApi } from "../../services/apiClient";
import { PRESET_LOCATIONS } from "../../utils/aqiTheme";
import { formatCoordinatePair, formatLocationLabel } from "../../utils/formatters";

interface LocationSelectorProps {
  selectedLocation: LocationPoint | null;
  onSelectLocation: (location: LocationPoint | null) => void;
}

export function LocationSelector({
  selectedLocation,
  onSelectLocation,
}: LocationSelectorProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationPoint[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("Enter at least 2 characters to search for a city.");
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setError(null);
    setHasSearched(true);

    try {
      const found = await searchLocationsApi(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setResults(found);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(
        err instanceof ApiClientError
          ? err.message
          : "City search failed. Please try again."
      );
      setResults([]);
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
      }
    }
  }

  function handleUseCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setError("Geolocation is not supported by your browser. Search for a city instead.");
      return;
    }

    setLocating(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onSelectLocation({
          name: "Current Location",
          latitude: Number(position.coords.latitude.toFixed(4)),
          longitude: Number(position.coords.longitude.toFixed(4)),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "auto",
        });
        setResults([]);
        setHasSearched(false);
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError("Location permission was denied. Please search for your city or pick a preset.");
        } else {
          setError("Unable to determine your coordinates. Please search for your city.");
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 }
    );
  }

  return (
    <section
      aria-labelledby="location-selector-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <p id="location-selector-heading" className="text-sm font-semibold text-slate-900">
            Location &amp; Air Quality Region
          </p>
        </div>

        {selectedLocation && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>
              Active:{" "}
              <strong className="text-slate-900">{formatLocationLabel(selectedLocation)}</strong>
              {selectedLocation.name === "Current Location" && (
                <span className="ml-1 font-normal text-slate-500">
                  ({formatCoordinatePair(selectedLocation.latitude, selectedLocation.longitude)})
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => onSelectLocation(null)}
              aria-label="Clear selected location"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSearch} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="location-search-input" className="sr-only">
            Search city or region
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="location-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city (e.g., Lahore, Salt Lake City, Milan)..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-600"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {searching ? "Searching..." : "Search"}
          </button>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Compass className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>{locating ? "Locating..." : "Use My Location"}</span>
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {hasSearched && !searching && results.length === 0 && !error && (
        <p className="mt-2 text-xs text-slate-600">
          No matching cities found for &ldquo;{query.trim()}&rdquo;. Try another city name.
        </p>
      )}

      {results.length > 0 && (
        <ul
          aria-label="City search results"
          className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50"
        >
          {results.map((loc) => (
            <li key={`${loc.name}-${loc.latitude}-${loc.longitude}`}>
              <button
                type="button"
                onClick={() => {
                  onSelectLocation(loc);
                  setResults([]);
                  setHasSearched(false);
                }}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm hover:bg-emerald-50"
              >
                <span className="font-medium text-slate-900">{formatLocationLabel(loc)}</span>
                <span className="text-xs text-slate-600">
                  {loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600">Winter smog presets:</span>
        {PRESET_LOCATIONS.map((preset) => {
          const isSelected =
            selectedLocation?.name === preset.name &&
            Math.abs(selectedLocation.latitude - preset.latitude) < 0.01;
          return (
            <button
              key={preset.name}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                onSelectLocation(preset);
                setResults([]);
                setHasSearched(false);
                setError(null);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
