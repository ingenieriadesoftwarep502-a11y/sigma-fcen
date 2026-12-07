/**
 * Administrative metrics endpoints (FASE-09, HU-10, RF-090 to RF-092).
 *
 * ADR-013, confirmed 2026-12-02: the six metrics are computed by the API with database
 * aggregates; this module only asks for them. Compliance (committed, fulfilled and
 * remaining hours) always covers the whole term, so dates are never sent for it.
 */

import { apiDownload, apiRequest, type DownloadedFile, queryString } from "@/lib/api-client";
import type { components } from "@/types/api";

type Schemas = components["schemas"];

export type MetricsDashboard = Schemas["Dashboard"];
export type MonitorCompliance = Schemas["MonitorCompliance"];
export type ComplianceStatus = MonitorCompliance["status"];
export type SubjectDemand = Schemas["SubjectDemand"];
export type PeakHour = Schemas["PeakHour"];
/** RF-093: a monitor's own compliance per assignment, without rating or identity. */
export type OwnCompliance = Schemas["OwnCompliance"];

export type MetricsFilters = {
  /** Term code; null is the current term. */
  term: string | null;
  /** Subject id; null is every subject. */
  subject: number | null;
  /** Calendar days in Bogotá ("2026-09-01"), both included. */
  dateFrom: string | null;
  dateTo: string | null;
};

export const NO_METRICS_FILTERS: MetricsFilters = {
  term: null,
  subject: null,
  dateFrom: null,
  dateTo: null,
};

const EXPORT_FALLBACK_NAME = "metricas.xlsx";
const EXPORT_TIMEOUT_MS = 60_000;

function dashboardQuery({ term, subject, dateFrom, dateTo }: MetricsFilters): string {
  return queryString({ term, subject, date_from: dateFrom, date_to: dateTo });
}

/** The six metrics of ADR-013 for a term, subject and date range. */
export function getMetricsDashboard(
  filters: MetricsFilters,
  signal?: AbortSignal,
): Promise<MetricsDashboard> {
  return apiRequest<MetricsDashboard>(`/analytics/dashboard/${dashboardQuery(filters)}`, {
    signal,
  });
}

/** Committed, fulfilled and remaining hours of every monitor, lowest compliance first. */
export function listMonitorCompliance(
  filters: MetricsFilters,
  signal?: AbortSignal,
): Promise<MonitorCompliance[]> {
  const query = queryString({ term: filters.term, subject: filters.subject });
  return apiRequest<MonitorCompliance[]>(`/analytics/compliance/${query}`, { signal });
}

/**
 * RF-093: the signed-in monitor's committed, fulfilled and remaining hours per assignment of a
 * term (null: the current one). Same formula as the administrator's panel.
 */
export function listMyCompliance(term: string | null, signal?: AbortSignal): Promise<OwnCompliance[]> {
  return apiRequest<OwnCompliance[]>(`/analytics/compliance/mine/${queryString({ term })}`, { signal });
}

/** RF-092: the panel as an .xlsx workbook with one sheet per block. */
export async function exportMetrics(
  filters: MetricsFilters,
): Promise<DownloadedFile & { filename: string }> {
  const file = await apiDownload(`/analytics/export/${dashboardQuery(filters)}`, {
    timeoutMs: EXPORT_TIMEOUT_MS,
  });
  return { blob: file.blob, filename: file.filename ?? EXPORT_FALLBACK_NAME };
}
