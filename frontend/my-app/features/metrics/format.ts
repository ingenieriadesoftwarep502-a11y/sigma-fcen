/** How the metrics panel words and scales its numbers (FASE-09). Pure, no React. */

import type { ComplianceStatus, PeakHour } from "@/lib/metrics";

const hoursFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat("es-CO");
const ratingFormat = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export const STATUS_LABELS: Record<ComplianceStatus, string> = {
  BEHIND: "Atrasado",
  ON_TRACK: "Al día",
  COMPLETED: "Cumplido",
};

/** Order in which the panel lists and filters the statuses: who needs attention first. */
export const STATUS_ORDER: readonly ComplianceStatus[] = ["BEHIND", "ON_TRACK", "COMPLETED"];

export const NOT_ENOUGH_DATA = "Sin datos suficientes";

export function formatHours(hours: number): string {
  return `${hoursFormat.format(hours)} h`;
}

export function formatPercent(value: number): string {
  return `${percentFormat.format(value)} %`;
}

export function formatCount(value: number): string {
  return countFormat.format(value);
}

export function formatRating(average: number | null | undefined): string {
  return average === null || average === undefined ? NOT_ENOUGH_DATA : ratingFormat.format(average);
}

function share(part: number, whole: number): number {
  return whole > 0 ? Math.min(Math.round((part / whole) * 1000) / 10, 100) : 0;
}

/** The fulfilled bar and the "expected by today" mark, both as 0–100 of the commitment. */
export function progressMarks({
  committed,
  fulfilled,
  expected,
}: {
  committed: number;
  fulfilled: number;
  expected: number;
}): { fulfilled: number; expected: number } {
  return { fulfilled: share(fulfilled, committed), expected: share(expected, committed) };
}

// --- Peak hours heatmap ----------------------------------------------------------------------

const DAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;
export const DAY_NAMES = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
] as const;
const SUNDAY = 6;

export type Heatmap = {
  days: { weekday: number; label: string; name: string }[];
  hours: number[];
  max: number;
  demandAt: (weekday: number, hour: number) => number;
};

/** Monday to Saturday (Sunday only with demand) by every hour between the first and last. */
export function buildHeatmap(peaks: readonly PeakHour[]): Heatmap {
  const cells = new Map(peaks.map((peak) => [`${peak.weekday}-${peak.hour}`, peak.demand]));
  const hoursWithDemand = peaks.map((peak) => peak.hour);
  const first = Math.min(...hoursWithDemand);
  const last = Math.max(...hoursWithDemand);
  const hours = peaks.length === 0 ? [] : Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const lastDay = peaks.some((peak) => peak.weekday === SUNDAY) ? SUNDAY : SUNDAY - 1;
  return {
    days: Array.from({ length: lastDay + 1 }, (_, weekday) => ({
      weekday,
      label: DAY_LABELS[weekday] ?? "",
      name: DAY_NAMES[weekday] ?? "",
    })),
    hours,
    max: Math.max(0, ...peaks.map((peak) => peak.demand)),
    demandAt: (weekday, hour) => cells.get(`${weekday}-${hour}`) ?? 0,
  };
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}
