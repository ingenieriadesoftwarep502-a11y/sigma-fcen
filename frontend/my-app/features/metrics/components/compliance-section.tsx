import DataTable, { type Column } from "@/components/ui/data-table";
import EmptyState from "@/components/ui/empty-state";
import ToggleChip from "@/components/ui/toggle-chip";
import type { ComplianceStatus, MonitorCompliance } from "@/lib/metrics";

import {
  formatCount,
  formatHours,
  formatPercent,
  formatRating,
  progressMarks,
  STATUS_LABELS,
  STATUS_ORDER,
} from "../format";
import styles from "./metrics.module.css";

const COLUMNS: readonly Column[] = [
  { label: "Monitor", className: styles.colMonitor },
  { label: "Asignatura", className: styles.colSubject },
  { label: "Comprometidas", className: styles.colHours },
  { label: "Cumplidas", className: styles.colHours },
  { label: "Faltantes", className: styles.colHours },
  { label: "Avance", className: styles.colProgress },
  { label: "Estado", className: styles.colStatus },
  { label: "Programadas", className: styles.colHours },
  { label: "Por registrar", className: styles.colHours },
  { label: "Valoración", className: styles.colRating },
];

const CHIP_LABELS: Record<ComplianceStatus, string> = {
  BEHIND: "Atrasados",
  ON_TRACK: "Al día",
  COMPLETED: "Cumplidos",
};

function Hours({ value, strong }: { value: number; strong?: boolean }) {
  return (
    <span className={styles.number} data-zero={value === 0 || undefined} data-strong={strong || undefined}>
      {formatHours(value)}
    </span>
  );
}

function ComplianceRow({ row }: { row: MonitorCompliance }) {
  const marks = progressMarks({
    committed: row.committed_hours,
    fulfilled: row.fulfilled_hours,
    expected: row.expected_hours,
  });
  return (
    <tr>
      <th scope="row">
        <span className={styles.primary} title={row.monitor.full_name}>
          {row.monitor.full_name}
        </span>
        <span className={styles.secondary} title={row.monitor.email}>
          {row.monitor.email}
        </span>
      </th>
      <td>
        <span className={styles.primary} title={row.subject.name}>
          {row.subject.name}
        </span>
        <span className={styles.secondary}>{row.subject.code}</span>
      </td>
      <td>
        <Hours value={row.committed_hours} />
      </td>
      <td>
        <Hours value={row.fulfilled_hours} strong />
      </td>
      <td>
        <Hours value={row.remaining_hours} strong={row.remaining_hours > 0} />
      </td>
      <td>
        <div className={styles.progress}>
          <span className={styles.number}>{formatPercent(row.compliance_pct)}</span>
          <div className={styles.bar} data-status={row.status} aria-hidden="true">
            <span className={styles.barFill} style={{ width: `${marks.fulfilled}%` }} />
            <span className={styles.barExpected} style={{ left: `${marks.expected}%` }} />
          </div>
          <span className={styles.muted}>{`A hoy: ${formatHours(row.expected_hours)}`}</span>
        </div>
      </td>
      <td>
        <span className={styles.status} data-status={row.status}>
          {STATUS_LABELS[row.status]}
        </span>
      </td>
      <td>
        <Hours value={row.scheduled_hours} />
      </td>
      <td>
        <span
          className={styles.number}
          data-zero={row.unrecorded_slots === 0 || undefined}
          data-alert={row.unrecorded_slots > 0 || undefined}
        >
          {`${formatCount(row.unrecorded_slots)} ${row.unrecorded_slots === 1 ? "franja" : "franjas"}`}
        </span>
      </td>
      <td>
        <span className={styles.number}>{formatRating(row.rating.average)}</span>
        <span className={styles.secondary}>{`${formatCount(row.rating.count)} evaluaciones`}</span>
      </td>
    </tr>
  );
}

type ComplianceSectionProps = {
  rows: readonly MonitorCompliance[];
  unrecordedSlots: number;
  status: ComplianceStatus | null;
  loading: boolean;
  onStatusChange: (status: ComplianceStatus | null) => void;
};

/**
 * M6: committed, fulfilled and remaining hours of every monitor, always over the whole
 * term, with a status filter and a warning for sessions still to be recorded. Presentational.
 */
export default function ComplianceSection({
  rows,
  unrecordedSlots,
  status,
  loading,
  onStatusChange,
}: ComplianceSectionProps) {
  const visible = status === null ? rows : rows.filter((row) => row.status === status);
  const countOf = (value: ComplianceStatus) => rows.filter((row) => row.status === value).length;

  return (
    <section className={styles.section} aria-labelledby="compliance-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="compliance-title" className={styles.sectionTitle}>
            Cumplimiento de horas por monitor
          </h2>
          <p className={styles.sectionLead}>
            Período completo: el rango de fechas no cambia estas cifras. La marca blanca de cada barra
            indica las horas que el monitor debería llevar a hoy.
          </p>
        </div>
        <div className={styles.chips} role="group" aria-label="Filtrar por estado">
          <ToggleChip pressed={status === null} onClick={() => onStatusChange(null)}>
            Todos <span className={styles.chipCount}>{rows.length}</span>
          </ToggleChip>
          {STATUS_ORDER.map((value) => (
            <ToggleChip
              key={value}
              pressed={status === value}
              onClick={() => onStatusChange(status === value ? null : value)}
            >
              {CHIP_LABELS[value]} <span className={styles.chipCount}>{countOf(value)}</span>
            </ToggleChip>
          ))}
        </div>
      </div>

      {unrecordedSlots > 0 && (
        <p className={styles.warning} role="note">
          {`Hay ${formatCount(unrecordedSlots)} ${
            unrecordedSlots === 1
              ? "franja terminada con reservas y sin sesión registrada"
              : "franjas terminadas con reservas y sin sesión registrada"
          }. Esas horas no cuentan como cumplidas hasta que el monitor registre la sesión.`}
        </p>
      )}

      <DataTable<MonitorCompliance>
        label="Cumplimiento por monitor"
        caption="Cumplimiento de horas por monitor, del menor al mayor porcentaje"
        loadingLabel="Cargando cumplimiento…"
        paginationLabel="Páginas de monitores"
        columns={COLUMNS}
        page={1}
        pageSize={Math.max(visible.length, 1)}
        data={{ count: visible.length, results: [...visible] }}
        loading={loading}
        error={null}
        empty={
          <EmptyState
            title={
              rows.length === 0
                ? "No hay monitores asignados en este alcance."
                : "Ningún monitor está en ese estado."
            }
          />
        }
        tableClassName={styles.complianceTable}
        renderRow={(row) => (
          <ComplianceRow key={`${row.monitor.id}-${row.subject.id}-${row.term}`} row={row} />
        )}
        onPageChange={() => undefined}
        onRetry={() => undefined}
      />
    </section>
  );
}
