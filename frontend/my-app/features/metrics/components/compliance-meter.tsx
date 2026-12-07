import type { OwnCompliance } from "@/lib/metrics";

import { formatHours, formatPercent, progressMarks, STATUS_LABELS } from "../format";
import styles from "./compliance-meter.module.css";

/**
 * RF-093: how a monitor is doing against one assignment's committed hours, with the same
 * figures the administrator reads (ADR-013, M6). Presentational.
 */
export default function ComplianceMeter({ compliance }: { compliance: OwnCompliance }) {
  const marks = progressMarks({
    committed: compliance.committed_hours,
    fulfilled: compliance.fulfilled_hours,
    expected: compliance.expected_hours,
  });
  const unrecorded = compliance.unrecorded_slots;

  return (
    <section className={styles.meter} aria-label="Tu avance en horas">
      <div className={styles.headline}>
        <span className={styles.pct}>{formatPercent(compliance.compliance_pct)}</span>
        <span className={styles.status} data-status={compliance.status}>
          {STATUS_LABELS[compliance.status]}
        </span>
      </div>
      <div className={styles.bar} data-status={compliance.status} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${marks.fulfilled}%` }} />
        <span className={styles.expected} style={{ left: `${marks.expected}%` }} />
      </div>
      <ul className={styles.facts}>
        <li>
          <span className={styles.strong}>
            {`${formatHours(compliance.fulfilled_hours)} de ${formatHours(compliance.committed_hours)} cumplidas`}
          </span>
        </li>
        <li>
          {compliance.remaining_hours > 0
            ? `Te faltan ${formatHours(compliance.remaining_hours)} · A hoy deberías llevar ${formatHours(compliance.expected_hours)}`
            : "Completaste las horas comprometidas del período"}
        </li>
        {compliance.scheduled_hours > 0 && (
          <li>{`${formatHours(compliance.scheduled_hours)} ya programadas en franjas futuras`}</li>
        )}
        {unrecorded > 0 && (
          <li className={styles.alert}>
            {`${unrecorded} ${unrecorded === 1 ? "franja por registrar" : "franjas por registrar"}: registra la sesión para que cuente`}
          </li>
        )}
      </ul>
    </section>
  );
}
