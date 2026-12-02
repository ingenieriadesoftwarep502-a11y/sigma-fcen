"use client";

import { useState } from "react";

import Alert from "@/components/ui/alert";
import Button from "@/components/ui/button";
import Icon from "@/components/ui/icon";
import PageHeader from "@/components/ui/page-header";
import { requestErrorMessage } from "@/lib/api-client";
import { saveFile } from "@/lib/download";
import { formatDay } from "@/lib/format";
import {
  type ComplianceStatus,
  exportMetrics,
  type MetricsDashboard,
  type MetricsFilters as Filters,
  NO_METRICS_FILTERS,
} from "@/lib/metrics";
import { dateRangeError } from "@/lib/teaching";
import { useUrlQuery } from "@/lib/use-url-query";

import { filtersFromParams, hasNarrowing, paramsFromFilters } from "../filters";
import { formatPercent } from "../format";
import { useMetricOptions, useMetrics } from "../use-metrics";
import ComplianceSection from "./compliance-section";
import DemandSection from "./demand-section";
import Formulas from "./formulas";
import KpiBand from "./kpi-band";
import styles from "./metrics.module.css";
import MetricsFilters from "./metrics-filters";
import PeakHours from "./peak-hours";

type Dates = { dateFrom: string | null; dateTo: string | null };

function TermProgress({ dashboard }: { dashboard: MetricsDashboard }) {
  const { term } = dashboard;
  if (!term) {
    return <Alert tone="error">No hay períodos académicos registrados todavía.</Alert>;
  }
  const progress = Math.round(term.progress * 1000) / 10;
  return (
    <div className={styles.term}>
      <p className={styles.termLine}>
        <span className={styles.termCode}>{`Período ${term.code}`}</span>
        <span>{`${formatDay(term.start_date)} – ${formatDay(term.end_date)}`}</span>
        <span>{`${formatPercent(progress)} del período transcurrido`}</span>
        {dashboard.subject && <span>{`Asignatura: ${dashboard.subject.name}`}</span>}
      </p>
      <div className={styles.track} aria-hidden="true">
        <span className={styles.trackFill} style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

function useExport() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download(filters: Filters) {
    setExporting(true);
    setError(null);
    try {
      const { blob, filename } = await exportMetrics(filters);
      saveFile(blob, filename);
    } catch (failure) {
      setError(requestErrorMessage(failure));
    } finally {
      setExporting(false);
    }
  }

  return { exporting, error, download };
}

/**
 * The administrative metrics panel (FASE-09, HU-10): the six metrics of ADR-013, monitor
 * compliance, demand by subject and peak hours. Filters live in the URL. Container.
 */
export default function MetricsPanel() {
  const url = useUrlQuery();
  const [filters, setFilters] = useState<Filters>(() => filtersFromParams(url.initial));
  const [dates, setDates] = useState<Dates>({ dateFrom: filters.dateFrom, dateTo: filters.dateTo });
  const [status, setStatus] = useState<ComplianceStatus | null>(null);
  const { metrics, error, loading, retry } = useMetrics(filters);
  const options = useMetricOptions(filters.term);
  const exporter = useExport();
  const rangeError = dateRangeError(dates.dateFrom, dates.dateTo);

  function apply(next: Filters) {
    setFilters(next);
    url.replace(paramsFromFilters(next));
  }

  function changeDates(next: Dates) {
    setDates(next);
    if (!dateRangeError(next.dateFrom, next.dateTo)) apply({ ...filters, ...next });
  }

  function clear() {
    setDates({ dateFrom: null, dateTo: null });
    setStatus(null);
    apply({ ...NO_METRICS_FILTERS, term: filters.term });
  }

  return (
    <section className={styles.page} aria-labelledby="metrics-title" aria-busy={loading}>
      <PageHeader
        title="Métricas"
        titleId="metrics-title"
        lead="Controla las horas de cada monitor, la demanda y la calidad del programa."
      >
        <Button size="sm" variant="ghost" softDisabled={exporter.exporting} onClick={() => exporter.download(filters)}>
          <Icon name="download" />
          {exporter.exporting ? "Exportando…" : "Exportar a Excel"}
        </Button>
      </PageHeader>

      <MetricsFilters
        filters={filters}
        dates={dates}
        rangeError={rangeError}
        terms={options.terms}
        subjects={options.subjects}
        canClear={hasNarrowing(filters) || dates.dateFrom !== null || dates.dateTo !== null}
        onTermChange={(term) => {
          setStatus(null);
          apply({ ...filters, term, subject: null });
        }}
        onSubjectChange={(subject) => apply({ ...filters, subject })}
        onDatesChange={changeDates}
        onClear={clear}
      />

      {exporter.error && <Alert tone="error">{exporter.error}</Alert>}
      {error && (
        <div className={styles.sectionHeader}>
          <Alert tone="error">{error}</Alert>
          <Button variant="ghost" size="sm" onClick={retry}>
            <Icon name="refresh" />
            Intentar de nuevo
          </Button>
        </div>
      )}

      {!metrics && !error && (
        <>
          <p role="status" className="sr-only">
            Cargando métricas…
          </p>
          <div className={styles.skeleton} aria-hidden="true" />
        </>
      )}

      {metrics && (
        <>
          <TermProgress dashboard={metrics.dashboard} />
          <KpiBand dashboard={metrics.dashboard} />
          <ComplianceSection
            rows={metrics.compliance}
            unrecordedSlots={metrics.dashboard.hours.unrecorded_slots}
            status={status}
            loading={loading}
            onStatusChange={setStatus}
          />
          <div className={styles.columns}>
            <DemandSection rows={metrics.dashboard.demand_by_subject} loading={loading} />
            <PeakHours peaks={metrics.dashboard.peak_hours} />
          </div>
          <Formulas />
        </>
      )}
    </section>
  );
}
