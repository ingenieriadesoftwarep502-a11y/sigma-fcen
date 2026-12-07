import DataTable, { type Column } from "@/components/ui/data-table";
import EmptyState from "@/components/ui/empty-state";
import type { SubjectDemand } from "@/lib/metrics";

import { formatCount } from "../format";
import styles from "./metrics.module.css";

const COLUMNS: readonly Column[] = [
  { label: "Asignatura", className: styles.colDemandSubject },
  { label: "Demanda", className: styles.colProgress },
  { label: "Atendidas", className: styles.colCount },
  { label: "Inasist.", className: styles.colCount },
  { label: "Canceladas", className: styles.colCount },
  { label: "Sesiones", className: styles.colCount },
  { label: "Estudiantes", className: styles.colCount },
  { label: "Monitores", className: styles.colCount },
];

function Count({ value }: { value: number }) {
  return (
    <span className={styles.number} data-zero={value === 0 || undefined}>
      {formatCount(value)}
    </span>
  );
}

/** M3: reservations per subject, with what answered them. Presentational. */
export default function DemandSection({
  rows,
  loading,
}: {
  rows: readonly SubjectDemand[];
  loading: boolean;
}) {
  const max = Math.max(1, ...rows.map((row) => row.demand));
  return (
    <section className={styles.section} aria-labelledby="demand-title">
      <div>
        <h2 id="demand-title" className={styles.sectionTitle}>
          Demanda por asignatura
        </h2>
        <p className={styles.sectionLead}>
          Reservas no canceladas. Una asignatura sin demanda con monitores asignados es capacidad ociosa.
        </p>
      </div>
      <DataTable<SubjectDemand>
        label="Demanda por asignatura"
        caption="Demanda por asignatura, de mayor a menor"
        loadingLabel="Cargando demanda…"
        paginationLabel="Páginas de asignaturas"
        columns={COLUMNS}
        page={1}
        pageSize={Math.max(rows.length, 1)}
        data={{ count: rows.length, results: [...rows] }}
        loading={loading}
        error={null}
        empty={<EmptyState title="No hay asignaturas con monitores ni reservas en este alcance." />}
        tableClassName={styles.demandTable}
        renderRow={(row) => (
          <tr key={row.subject.id}>
            <th scope="row">
              <span className={styles.primary} title={row.subject.name}>
                {row.subject.name}
              </span>
              <span className={styles.secondary}>{row.subject.code}</span>
            </th>
            <td>
              <div className={styles.demandBar}>
                <span className={styles.number} data-strong>
                  {formatCount(row.demand)}
                </span>
                <span className={styles.demandTrack} aria-hidden="true">
                  <span
                    className={styles.demandFill}
                    style={{ width: `${(row.demand / max) * 100}%` }}
                  />
                </span>
              </div>
            </td>
            <td>
              <Count value={row.completed} />
            </td>
            <td>
              <Count value={row.no_show} />
            </td>
            <td>
              <Count value={row.cancelled} />
            </td>
            <td>
              <Count value={row.sessions} />
            </td>
            <td>
              <Count value={row.students_attended} />
            </td>
            <td>
              <Count value={row.monitors} />
            </td>
          </tr>
        )}
        onPageChange={() => undefined}
        onRetry={() => undefined}
      />
    </section>
  );
}
