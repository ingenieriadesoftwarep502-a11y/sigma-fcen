"use client";

import { useEffect, useState } from "react";

import { requestErrorMessage } from "@/lib/api-client";
import { listAllTerms, listSubjects, NO_SUBJECT_FILTERS, type Subject, type Term } from "@/lib/catalog";
import {
  getMetricsDashboard,
  listMonitorCompliance,
  type MetricsDashboard,
  type MetricsFilters,
  type MonitorCompliance,
} from "@/lib/metrics";

export type Metrics = { dashboard: MetricsDashboard; compliance: MonitorCompliance[] };

type State = {
  /** Kept while the next filters load, so the panel never flashes empty. */
  data: Metrics | null;
  error: string | null;
  /** The request (filters and attempt) the state answers. */
  key: string;
};

/**
 * The dashboard and the monitor compliance for some filters, read together so every block
 * of the panel always describes the same scope.
 */
export function useMetrics(filters: MetricsFilters) {
  const [attempt, setAttempt] = useState(0);
  const { term, subject, dateFrom, dateTo } = filters;
  const key = `${term}|${subject}|${dateFrom}|${dateTo}#${attempt}`;
  const [state, setState] = useState<State>({ data: null, error: null, key: "" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const scope = { term, subject, dateFrom, dateTo };
    Promise.all([getMetricsDashboard(scope, signal), listMonitorCompliance(scope, signal)]).then(
      ([dashboard, compliance]) => {
        if (!signal.aborted) setState({ data: { dashboard, compliance }, error: null, key });
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState((current) => ({ data: current.data, error: requestErrorMessage(error), key }));
        }
      },
    );
    return () => controller.abort();
  }, [term, subject, dateFrom, dateTo, attempt, key]);

  return {
    metrics: state.data,
    error: state.key === key ? state.error : null,
    loading: state.key !== key,
    retry: () => setAttempt((current) => current + 1),
  };
}

/** How many subjects the subject filter offers at most (the API's largest page). */
const SUBJECT_OPTIONS = 100;

/**
 * The terms and the subjects with monitors in the selected term, for the filters. A failure
 * only leaves a filter with fewer options: the metrics still load.
 */
export function useMetricOptions(term: string | null) {
  const [terms, setTerms] = useState<Term[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    listAllTerms(controller.signal).then(
      (found) => !controller.signal.aborted && setTerms(found),
      () => undefined,
    );
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listSubjects(
      1,
      { ...NO_SUBJECT_FILTERS, hasMonitors: true, term },
      controller.signal,
      SUBJECT_OPTIONS,
    ).then(
      (page) => !controller.signal.aborted && setSubjects(page.results),
      () => undefined,
    );
    return () => controller.abort();
  }, [term]);

  return { terms, subjects };
}
