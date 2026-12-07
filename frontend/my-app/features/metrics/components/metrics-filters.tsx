import Button from "@/components/ui/button";
import SelectField from "@/components/ui/select-field";
import TextField from "@/components/ui/text-field";
import type { Subject, Term } from "@/lib/catalog";
import type { MetricsFilters as Filters } from "@/lib/metrics";

import styles from "./metrics.module.css";

type MetricsFiltersProps = {
  filters: Filters;
  /** The date inputs as typed, which may not be applied yet (an inverted range). */
  dates: { dateFrom: string | null; dateTo: string | null };
  rangeError: string | null;
  terms: readonly Term[];
  subjects: readonly Subject[];
  canClear: boolean;
  onTermChange: (term: string | null) => void;
  onSubjectChange: (subject: number | null) => void;
  onDatesChange: (dates: { dateFrom: string | null; dateTo: string | null }) => void;
  onClear: () => void;
};

/** Term, subject and date range of the panel (RF-091). Presentational. */
export default function MetricsFilters({
  filters,
  dates,
  rangeError,
  terms,
  subjects,
  canClear,
  onTermChange,
  onSubjectChange,
  onDatesChange,
  onClear,
}: MetricsFiltersProps) {
  return (
    <form className={styles.filters} aria-label="Filtros de las métricas" onSubmit={(e) => e.preventDefault()}>
      <SelectField
        id="metrics-term"
        label="Período"
        variant="form"
        value={filters.term ?? ""}
        onChange={(value) => onTermChange(value || null)}
      >
        <option value="">Período actual</option>
        {terms.map((term) => (
          <option key={term.id} value={term.code}>
            {term.code}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="metrics-subject"
        label="Asignatura"
        variant="form"
        value={filters.subject === null ? "" : String(filters.subject)}
        onChange={(value) => onSubjectChange(value ? Number(value) : null)}
      >
        <option value="">Todas las asignaturas</option>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {`${subject.code} · ${subject.name}`}
          </option>
        ))}
      </SelectField>
      <TextField
        id="metrics-date-from"
        label="Desde"
        type="date"
        value={dates.dateFrom ?? ""}
        onChange={(event) => onDatesChange({ ...dates, dateFrom: event.target.value || null })}
      />
      <TextField
        id="metrics-date-to"
        label="Hasta"
        type="date"
        value={dates.dateTo ?? ""}
        errors={rangeError ? [rangeError] : []}
        onChange={(event) => onDatesChange({ ...dates, dateTo: event.target.value || null })}
      />
      <Button type="button" variant="ghost" size="sm" className={styles.clear} disabled={!canClear} onClick={onClear}>
        Limpiar filtros
      </Button>
    </form>
  );
}
