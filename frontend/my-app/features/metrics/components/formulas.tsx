import styles from "./metrics.module.css";

/** ADR-013, confirmed 2026-12-02: the panel states how it computes each figure (FASE-09 DoD). */
const FORMULAS: readonly [string, string][] = [
  [
    "Alcance",
    "Una sesión o reserva cuenta según su franja: asignatura, período y día de inicio en hora de Bogotá. Las fechas filtran todo menos el cumplimiento de horas.",
  ],
  [
    "Monitorías realizadas",
    "Sesiones registradas por los monitores. Se separan las que tuvieron al menos un estudiante presente de las que solo tuvieron inasistencias.",
  ],
  ["Estudiantes atendidos", "Estudiantes distintos con al menos una asistencia confirmada."],
  [
    "Demanda",
    "Reservas que no fueron canceladas a tiempo: confirmadas, atendidas e inasistencias (una cancelación tardía ya cuenta como inasistencia). Las canceladas se muestran aparte y no suman.",
  ],
  ["Tasa de asistencia", "Atendidas ÷ (atendidas + inasistencias) × 100."],
  ["Horarios de mayor demanda", "La misma demanda, agrupada por día de la semana y hora de inicio."],
  [
    "Valoración",
    "Promedio de las calificaciones (1 a 5) con 2 decimales. Con menos de 2 evaluaciones se muestra «Sin datos suficientes».",
  ],
  ["Horas comprometidas", "Total del período asignado al monitor en la asignatura."],
  [
    "Horas cumplidas",
    "Suma de la duración que el monitor registró en sus sesiones del período, aunque ningún estudiante haya llegado.",
  ],
  ["Horas faltantes", "Comprometidas − cumplidas, nunca menos de 0. El total suma la brecha de cada monitor."],
  ["Horas esperadas a hoy", "Comprometidas × fracción del período transcurrida (incluido hoy)."],
  [
    "Estado",
    "Cumplido si cumplidas ≥ comprometidas; al día si cumplidas ≥ esperadas a hoy; atrasado en otro caso.",
  ],
  ["Horas programadas", "Duración de las franjas futuras no canceladas del monitor en la asignatura."],
  [
    "Franjas por registrar",
    "Franjas ya terminadas, no canceladas, con reservas confirmadas y sin sesión registrada.",
  ],
];

export default function Formulas() {
  return (
    <details className={styles.formulas}>
      <summary>¿Cómo se calcula cada cifra?</summary>
      <dl className={styles.formulaList}>
        {FORMULAS.map(([term, formula]) => (
          <div key={term} className={styles.formula}>
            <dt>{term}</dt>
            <dd>{formula}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
