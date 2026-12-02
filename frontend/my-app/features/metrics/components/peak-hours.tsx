import type { CSSProperties } from "react";

import EmptyState from "@/components/ui/empty-state";
import type { PeakHour } from "@/lib/metrics";

import { buildHeatmap, DAY_NAMES, formatCount, formatHour } from "../format";
import styles from "./metrics.module.css";

const TOP = 3;
/** Above this share of the busiest cell the number switches to dark ink for contrast. */
const STRONG_SHARE = 0.6;

function reservations(count: number): string {
  return `${formatCount(count)} ${count === 1 ? "reserva" : "reservas"}`;
}

/** M4: demand by local weekday and start hour, as a heatmap with the top slots spelled out. */
export default function PeakHours({ peaks }: { peaks: readonly PeakHour[] }) {
  const heatmap = buildHeatmap(peaks);
  return (
    <section className={styles.section} aria-labelledby="peaks-title">
      <div>
        <h2 id="peaks-title" className={styles.sectionTitle}>
          Horarios de mayor demanda
        </h2>
        <p className={styles.sectionLead}>Reservas no canceladas por día y hora de inicio (hora de Bogotá).</p>
      </div>
      {peaks.length === 0 ? (
        <div className={styles.emptyBox}>
          <EmptyState title="No hay reservas en este alcance." />
        </div>
      ) : (
        <>
          <p className={styles.top}>
            {peaks.slice(0, TOP).map((peak, index) => (
              <span key={`${peak.weekday}-${peak.hour}`}>
                {`${index + 1}. `}
                <strong>{`${DAY_NAMES[peak.weekday]} ${formatHour(peak.hour)}`}</strong>
                {` · ${reservations(peak.demand)}`}
              </span>
            ))}
          </p>
          <div className={styles.heatScroller} role="region" aria-label="Mapa de demanda" tabIndex={0}>
            <table className={styles.heatmap}>
              <caption className="sr-only">Reservas por día de la semana y hora de inicio</caption>
              <thead>
                <tr>
                  <td />
                  {heatmap.days.map((day) => (
                    <th key={day.weekday} scope="col" abbr={day.name}>
                      {day.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatmap.hours.map((hour) => (
                  <tr key={hour}>
                    <th scope="row">{formatHour(hour)}</th>
                    {heatmap.days.map((day) => {
                      const demand = heatmap.demandAt(day.weekday, hour);
                      const share = heatmap.max > 0 ? demand / heatmap.max : 0;
                      return (
                        <td
                          key={day.weekday}
                          className={styles.cell}
                          style={{ "--share": share } as CSSProperties}
                          data-empty={demand === 0 || undefined}
                          data-strong={share >= STRONG_SHARE || undefined}
                          aria-label={`${day.name} ${formatHour(hour)}: ${reservations(demand)}`}
                        >
                          {demand}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
