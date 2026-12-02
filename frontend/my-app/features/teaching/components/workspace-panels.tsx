"use client";

import { useState } from "react";

import Avatar from "@/components/ui/avatar";
import { hoursLabel } from "@/features/catalog/labels";
import { ratingLabel } from "@/lib/evaluations";
import { formatDate } from "@/lib/format";
import { initialsOfFullName } from "@/lib/people";
import type { FrequentTopic, TeachingCourse, TeachingStudent } from "@/lib/teaching";

import { attendancePerSession, type CombinedRating } from "../indicators";
import { sessionCountLabel } from "../labels";
import type { RatedMonitor } from "../use-course-overview";
import styles from "./workspace.module.css";

const numberFormat = new Intl.NumberFormat("es-CO");
const oneDecimal = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

/** How many students the list shows before it offers the rest. */
const VISIBLE_STUDENTS = 6;

function evaluationCountLabel(count: number): string {
  return `${numberFormat.format(count)} ${count === 1 ? "evaluación" : "evaluaciones"}`;
}

type Figure = { label: string; value: string | null; note: string | null; tone?: "accent" };

/**
 * The subject's headline figures. Sessions and students come with the course; attendances and
 * the rating need the overview, so they show a placeholder until it settles (`null`).
 * Presentational.
 */
export function WorkspaceFigures({
  course,
  attendances,
  rating,
}: {
  course: TeachingCourse;
  attendances: number | null;
  rating: CombinedRating | null | undefined;
}) {
  const perSession = attendances === null ? null : attendancePerSession(attendances, course.session_count);
  const figures: Figure[] = [
    {
      label: "Sesiones realizadas",
      value: numberFormat.format(course.session_count),
      note: course.monitor_count === 1 ? "Con 1 monitor" : `Con ${course.monitor_count} monitores`,
      tone: "accent",
    },
    {
      label: "Estudiantes atendidos",
      value: numberFormat.format(course.student_count),
      note: "Personas distintas que asistieron",
    },
    {
      label: "Asistencias",
      value: attendances === null ? null : numberFormat.format(attendances),
      note:
        attendances === null
          ? null
          : perSession === null
            ? "Sin sesiones todavía"
            : `${oneDecimal.format(perSession)} por sesión en promedio`,
    },
    {
      label: "Valoración de monitores",
      value: rating === undefined ? null : rating ? oneDecimal.format(rating.average) : "Sin datos suficientes",
      note:
        rating === undefined
          ? null
          : rating
            ? `de 5 · ${evaluationCountLabel(rating.count)}`
            : "Se publica con suficientes evaluaciones",
    },
  ];

  return (
    <section className={styles.band} aria-labelledby="workspace-figures-title">
      <h2 id="workspace-figures-title" className="sr-only">
        Indicadores de la materia
      </h2>
      <dl className={styles.figures}>
        {figures.map((figure) => (
          <div key={figure.label} className={styles.figure} data-tone={figure.tone}>
            <dt className={styles.figureLabel}>{figure.label}</dt>
            {figure.value === null ? (
              <dd className={styles.figurePending} aria-hidden="true" />
            ) : (
              <dd
                className={styles.figureValue}
                data-long={figure.value.length > 6 || undefined}
              >
                {figure.value}
              </dd>
            )}
            {figure.note && <dd className={styles.figureNote}>{figure.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The most repeated topics as a ranking with proportional bars (RF-083). Presentational. */
export function TopicRanking({ topics }: { topics: FrequentTopic[] }) {
  const top = Math.max(1, ...topics.map((topic) => topic.session_count));
  return (
    <section className={styles.panel} aria-labelledby="workspace-topics-title">
      <header className={styles.panelHeader}>
        <h2 id="workspace-topics-title" className={styles.panelTitle}>
          Dificultades frecuentes
        </h2>
        <p className={styles.hint}>Los temas más trabajados en las sesiones de monitoría.</p>
      </header>
      {topics.length === 0 ? (
        <p className={styles.none}>Aún no hay temas registrados en las sesiones de esta materia.</p>
      ) : (
        <ol className={styles.ranking} aria-label="Dificultades frecuentes">
          {topics.map((topic, index) => (
            <li key={topic.id} className={styles.topic}>
              <span className={styles.topicRank} aria-hidden="true">
                {index + 1}
              </span>
              <span className={styles.topicBody}>
                <span className={styles.topicLine}>
                  <span className={styles.topicName}>{topic.name}</span>
                  <span className={styles.topicCount}>{sessionCountLabel(topic.session_count)}</span>
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    data-lead={index === 0 || undefined}
                    style={{ width: `${(topic.session_count / top) * 100}%` }}
                  />
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function MonitorRatingText({ monitor }: { monitor: RatedMonitor }) {
  const { rating } = monitor;
  if (!rating) return <span className={styles.muted}>Valoración no disponible</span>;
  if (!rating.published || rating.average === null) {
    return <span className={styles.muted}>Sin valoración suficiente</span>;
  }
  return <span className={styles.rating}>{ratingLabel(rating.average)}</span>;
}

/** The monitors assigned to the subject, with their load and rating (RF-080). Presentational. */
export function MonitorRoster({ monitors }: { monitors: RatedMonitor[] }) {
  return (
    <section className={styles.panel} aria-labelledby="workspace-monitors-title">
      <header className={styles.panelHeader}>
        <h2 id="workspace-monitors-title" className={styles.panelTitle}>
          Monitores
        </h2>
        <p className={styles.hint}>Asignados a la materia en este período.</p>
      </header>
      {monitors.length === 0 ? (
        <p className={styles.none}>Aún no hay monitores asignados a esta materia.</p>
      ) : (
        <ul className={styles.roster} aria-label="Monitores de la materia">
          {monitors.map((monitor) => (
            <li key={`${monitor.id}-${monitor.subject.id}`} className={styles.monitor}>
              <Avatar initials={initialsOfFullName(monitor.full_name, monitor.email)} />
              <span className={styles.person}>
                <span className={styles.personName}>{monitor.full_name || monitor.email}</span>
                <a className={styles.email} href={`mailto:${monitor.email}`}>
                  {monitor.email}
                </a>
                <span className={styles.facts}>
                  <span title="Horas comprometidas">{hoursLabel(monitor.committed_hours)}</span>
                  <span aria-hidden="true">·</span>
                  <span title="Sesiones registradas">{sessionCountLabel(monitor.session_count)}</span>
                  <span aria-hidden="true">·</span>
                  <MonitorRatingText monitor={monitor} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The students who attended, most active first as the API sends them (RF-082). Presentational. */
export function StudentList({ students }: { students: TeachingStudent[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? students : students.slice(0, VISIBLE_STUDENTS);
  const hidden = students.length - visible.length;

  return (
    <section className={styles.panel} aria-labelledby="workspace-students-title">
      <header className={styles.panelHeader}>
        <h2 id="workspace-students-title" className={styles.panelTitle}>
          Estudiantes atendidos
        </h2>
        <p className={styles.hint}>Quiénes asistieron y cuántas veces.</p>
      </header>
      {students.length === 0 ? (
        <p className={styles.none}>Ningún estudiante ha asistido todavía.</p>
      ) : (
        <>
          <ul className={styles.rows} aria-label="Estudiantes atendidos">
            {/* Only names reach the browser (RNF-SEC-004), so the position is the key. */}
            {visible.map((student, index) => (
              <li key={index} className={styles.row}>
                <span className={styles.person}>
                  <span className={styles.personName}>{student.full_name || "Sin nombre"}</span>
                  <span className={styles.muted}>{`Última vez: ${formatDate(student.last_attended_at)}`}</span>
                </span>
                <span className={styles.rowFigure} title="Sesiones a las que asistió">
                  {sessionCountLabel(student.session_count)}
                </span>
              </li>
            ))}
          </ul>
          {(hidden > 0 || expanded) && (
            <button
              type="button"
              className={styles.more}
              aria-expanded={expanded}
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? "Mostrar menos" : `Ver los ${numberFormat.format(students.length)} estudiantes`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Placeholder panels while the overview loads. Presentational. */
export function PanelSkeleton() {
  return <div className={styles.skeleton} aria-hidden="true" />;
}
