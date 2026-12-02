/**
 * The metrics filters as URL query parameters, so a view survives a reload and can be
 * shared. Malformed values are dropped rather than sent to the API.
 */

import { isTermCode } from "@/lib/catalog";
import { type MetricsFilters, NO_METRICS_FILTERS } from "@/lib/metrics";

const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function day(value: string | null): string | null {
  return value !== null && DAY_PATTERN.test(value) ? value : null;
}

function positiveId(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 ? id : null;
}

export function filtersFromParams(params: Pick<URLSearchParams, "get">): MetricsFilters {
  const term = params.get("periodo");
  return {
    term: term !== null && isTermCode(term) ? term : NO_METRICS_FILTERS.term,
    subject: positiveId(params.get("asignatura")),
    dateFrom: day(params.get("desde")),
    dateTo: day(params.get("hasta")),
  };
}

export function paramsFromFilters({ term, subject, dateFrom, dateTo }: MetricsFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (term) params.set("periodo", term);
  if (subject !== null) params.set("asignatura", String(subject));
  if (dateFrom) params.set("desde", dateFrom);
  if (dateTo) params.set("hasta", dateTo);
  return params;
}

/** True when the view covers less than a whole term: a subject or a date range. */
export function hasNarrowing({ subject, dateFrom, dateTo }: MetricsFilters): boolean {
  return subject !== null || dateFrom !== null || dateTo !== null;
}
