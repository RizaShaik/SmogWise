import type { AqiCategoryId, LocationPoint, VentilationStatus } from "@shared/schemas";

export interface AqiCategoryStyle {
  badgeClass: string;
  panelClass: string;
  accentHex: string;
  shortTag: string;
  iconName: "check" | "info" | "alert" | "shield" | "octagon";
}

export const AQI_CATEGORY_STYLES: Record<AqiCategoryId, AqiCategoryStyle> = {
  good: {
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
    panelClass: "border-emerald-200 bg-emerald-50/50",
    accentHex: "#15803d",
    shortTag: "Low Risk",
    iconName: "check",
  },
  moderate: {
    badgeClass: "bg-amber-50 text-amber-950 border-amber-300",
    panelClass: "border-amber-200 bg-amber-50/50",
    accentHex: "#a16207",
    shortTag: "Moderate",
    iconName: "info",
  },
  unhealthy_sensitive: {
    badgeClass: "bg-orange-50 text-orange-950 border-orange-300",
    panelClass: "border-orange-200 bg-orange-50/50",
    accentHex: "#c2410c",
    shortTag: "Sensitive Risk",
    iconName: "alert",
  },
  unhealthy: {
    badgeClass: "bg-red-50 text-red-950 border-red-300",
    panelClass: "border-red-200 bg-red-50/50",
    accentHex: "#b91c1c",
    shortTag: "Unhealthy",
    iconName: "shield",
  },
  very_unhealthy: {
    badgeClass: "bg-purple-50 text-purple-950 border-purple-300",
    panelClass: "border-purple-200 bg-purple-50/50",
    accentHex: "#7e22ce",
    shortTag: "Health Alert",
    iconName: "octagon",
  },
  hazardous: {
    badgeClass: "bg-rose-100 text-rose-950 border-rose-400",
    panelClass: "border-rose-300 bg-rose-50/70",
    accentHex: "#881337",
    shortTag: "Emergency",
    iconName: "octagon",
  },
};

export const VENTILATION_STATUS_STYLES: Record<
  VentilationStatus,
  { badgeClass: string; label: string }
> = {
  favorable_to_ventilate: {
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
    label: "Favorable to Ventilate",
  },
  brief_window_only: {
    badgeClass: "bg-amber-50 text-amber-950 border-amber-300",
    label: "Brief Window Only",
  },
  limit_outdoor_air: {
    badgeClass: "bg-orange-50 text-orange-950 border-orange-300",
    label: "Keep Windows Mostly Closed",
  },
  keep_sealed_filter_indoors: {
    badgeClass: "bg-red-50 text-red-950 border-red-300",
    label: "Seal Windows & Filter Indoors",
  },
};

export const PRESET_LOCATIONS: LocationPoint[] = [
  {
    name: "Lahore",
    country: "Pakistan",
    admin1: "Punjab",
    latitude: 31.5497,
    longitude: 74.3436,
    timezone: "Asia/Karachi",
  },
  {
    name: "New Delhi",
    country: "India",
    admin1: "Delhi",
    latitude: 28.6139,
    longitude: 77.209,
    timezone: "Asia/Kolkata",
  },
  {
    name: "Salt Lake City",
    country: "United States",
    admin1: "Utah",
    latitude: 40.7608,
    longitude: -111.891,
    timezone: "America/Denver",
  },
  {
    name: "Milan",
    country: "Italy",
    admin1: "Lombardy",
    latitude: 45.4642,
    longitude: 9.19,
    timezone: "Europe/Rome",
  },
  {
    name: "Beijing",
    country: "China",
    admin1: "Beijing",
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
  },
];
