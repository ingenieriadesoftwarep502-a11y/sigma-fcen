"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import Alert from "@/components/ui/alert";
import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import Icon from "@/components/ui/icon";
import TermSelect from "@/features/catalog/components/term-select";
import { useTerms } from "@/features/catalog/use-catalog-reference";
import { requestErrorMessage } from "@/lib/api-client";
import { isTermCode } from "@/lib/catalog";
import { listTeachingCourses, type TeachingCourse } from "@/lib/teaching";
import { useUrlQuery } from "@/lib/use-url-query";

// The back link looks the same as on the subject pages.
import page from "../../catalog/components/subject-detail.module.css";
import { openCourse, parseCourseId, workspacePath } from "../course-choice";
import CourseCard from "./course-card";
import CourseWorkspace from "./course-workspace";
import styles from "./workspace.module.css";

type Request = { term: string | null; attempt: number };

type CoursesState =
  | { status: "loading" }
  | { status: "ready"; request: Request; courses: TeachingCourse[] }
  | { status: "error"; request: Request; message: string };

/** The subject's name with its code, group and term. Presentational. */
function SubjectHeading({ course }: { course: TeachingCourse }) {
  return (
    <div className={styles.heading}>
      <p className={styles.meta}>
        <span className={styles.code}>{course.subject.code}</span>
        <span>{`Grupo ${course.group}`}</span>
        <span aria-hidden="true">·</span>
        <span>{`Período ${course.term}`}</span>
      </p>
      <h1 id="workspace-title" className={styles.title}>
        {course.subject.name}
      </h1>
    </div>
  );
}

/**
 * The teacher's workspace (HU-09, FASE-08): the term's subjects as cards, and for the one
 * picked its indicators, difficulties, monitors, students, material and sessions on one
 * screen. A subject opens only from its card (or a link naming it), even when it is the only
 * one. Everything is filtered by the server to the teacher's own courses (RN-009.1).
 * Container: owns the term; the course in view is the one the URL names (`curso`).
 */
export default function SubjectWorkspace() {
  const url = useUrlQuery();
  // Read live: the cards and the back link navigate by changing `curso` in the URL.
  const requested = parseCourseId(useSearchParams().get("curso"));
  const [request, setRequest] = useState<Request>(() => {
    const term = url.initial.get("periodo");
    return { term: term && isTermCode(term) ? term : null, attempt: 0 };
  });
  const [state, setState] = useState<CoursesState>({ status: "loading" });
  const { terms, current } = useTerms();

  useEffect(() => {
    const controller = new AbortController();
    listTeachingCourses(request.term, controller.signal).then(
      (courses) => {
        if (!controller.signal.aborted) setState({ status: "ready", request, courses });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", request, message: requestErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [request]);

  /** Another term shows its own subjects, so the course in view leaves the URL. */
  function changeTerm(term: string | null) {
    setRequest((currentRequest) => ({ term, attempt: currentRequest.attempt + 1 }));
    const params = new URLSearchParams();
    if (term) params.set("periodo", term);
    url.replace(params);
  }

  const settled = state.status !== "loading" && state.request === request;
  const courses = state.status === "ready" && settled ? state.courses : null;
  const selected = courses ? openCourse(courses, requested) : null;
  const termLabel = request.term ?? current?.code ?? null;

  return (
    <section
      className={styles.page}
      aria-labelledby={selected ? "workspace-title" : "workspace-fallback-title"}
    >
      {selected && (
        <Link href={workspacePath(request.term)} className={page.back}>
          <Icon name="chevron" className={page.backIcon} />
          Mis materias
        </Link>
      )}

      <header className={styles.header}>
        {selected ? (
          <SubjectHeading course={selected} />
        ) : (
          <div className={styles.heading}>
            <h1 id="workspace-fallback-title" className={styles.title}>
              Mis materias
            </h1>
          </div>
        )}
        <div className={styles.controls}>
          <TermSelect
            id="workspace-term"
            value={request.term}
            terms={terms}
            current={current}
            onChange={changeTerm}
            className={styles.termSelect}
          />
        </div>
      </header>

      {state.status === "error" && settled && (
        <div className={styles.failure}>
          <Alert tone="error">{state.message}</Alert>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setRequest((currentRequest) => ({
                ...currentRequest,
                attempt: currentRequest.attempt + 1,
              }))
            }
          >
            <Icon name="refresh" />
            Intentar de nuevo
          </Button>
        </div>
      )}

      {!settled && (
        <>
          <p role="status" className="sr-only">
            Cargando tus materias…
          </p>
          <div className={styles.skeletonBand} aria-hidden="true" />
        </>
      )}

      {courses && courses.length === 0 && (
        <div className={styles.empty}>
          <EmptyState title="Aún no tienes una materia asignada en este período.">
            <p>
              {termLabel
                ? `Si dictas un grupo en ${termLabel}, pide a la coordinación que te asigne como docente. También puedes consultar otro período.`
                : "Cuando la coordinación te asigne un grupo, tu materia aparecerá aquí."}
            </p>
          </EmptyState>
        </div>
      )}

      {courses && courses.length > 0 && !selected && (
        <ul className={styles.courses} aria-label="Tus materias">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} href={workspacePath(request.term, course.id)} />
            </li>
          ))}
        </ul>
      )}

      {selected && <CourseWorkspace key={selected.id} course={selected} />}
    </section>
  );
}
