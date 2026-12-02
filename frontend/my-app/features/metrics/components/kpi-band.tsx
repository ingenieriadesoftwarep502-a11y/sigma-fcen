import type { MetricsDashboard } from "@/lib/metrics";

import { formatCount, formatHours, formatPercent, formatRating } from "../format";
import styles from "./metrics.module.css";

type Figure = { label: string; value: string; note: string; tone?: "accent" | "warning" };

function figuresOf({ sessions, students_attended, reservations, rating, hours }: MetricsDashboard): Figure[] {
  return [
    {
      label: "Monitorías realizadas",
      value: formatCount(sessions.total),
      note: `${formatCount(sessions.with_attendance)} con asistencia · ${formatCount(sessions.only_no_show)} solo inasistencia`,
    },
    {
      label: "Estudiantes atendidos",
      value: formatCount(students_attended),
      note: "Distintos, con asistencia confirmada",
    },
    {
      label: "Demanda",
      value: formatCount(reservations.demand),
      note: `Reservas no canceladas · ${formatPercent(reservations.attendance_rate)} de asistencia`,
    },
    {
      label: "Valoración promedio",
      value: rating.sufficient ? formatRating(rating.average) : "—",
      note: rating.sufficient
        ? `${formatCount(rating.count)} evaluaciones, escala 1 a 5`
        : "Sin datos suficientes (mínimo 2 evaluaciones)",
    },
    {
      label: "Horas cumplidas",
      value: formatHours(hours.fulfilled),
      note: `de ${formatHours(hours.committed)} comprometidas · ${formatPercent(hours.compliance_pct)}`,
      tone: "accent",
    },
    {
      label: "Horas faltantes",
      value: formatHours(hours.remaining),
      note: `A hoy deberían llevarse ${formatHours(hours.expected)}`,
      tone: hours.fulfilled < hours.expected ? "warning" : undefined,
    },
  ];
}

/** The six headline figures of ADR-013 as one band. Presentational. */
export default function KpiBand({ dashboard }: { dashboard: MetricsDashboard }) {
  return (
    <section className={styles.band} aria-label="Indicadores del período">
      <dl className={styles.figures}>
        {figuresOf(dashboard).map((figure) => (
          <div key={figure.label} className={styles.figure} data-tone={figure.tone}>
            <dt className={styles.figureLabel}>{figure.label}</dt>
            <dd className={styles.figureValue}>{figure.value}</dd>
            <dd className={styles.figureNote}>{figure.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
