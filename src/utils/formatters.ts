import { STALE_DATA_THRESHOLD_MS } from "@shared/constants";

export function formatHourShort(isoTime: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(isoTime);
  if (!match) return isoTime;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour} ${suffix}`;
}

export function formatHourFull(isoTime: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(isoTime);
  if (!match) return isoTime;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:00 ${suffix}`;
}

export function formatTimestamp(isoString: string): string {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return "Unknown time";
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isSnapshotStale(fetchedAt: string, nowMs = Date.now()): boolean {
  const ms = Date.parse(fetchedAt);
  if (!Number.isFinite(ms)) return true;
  return nowMs - ms > STALE_DATA_THRESHOLD_MS;
}

export function formatLocationLabel(location: {
  name: string;
  admin1?: string;
  country?: string;
}): string {
  return [location.name, location.admin1, location.country].filter(Boolean).join(", ");
}

export function formatCoordinatePair(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°`;
}

export function getTodayStorageKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
