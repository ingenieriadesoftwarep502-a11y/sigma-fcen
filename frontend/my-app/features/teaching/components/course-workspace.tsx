"use client";

import Alert from "@/components/ui/alert";
import Button from "@/components/ui/button";
import Icon from "@/components/ui/icon";
import MaterialGate from "@/features/materials/components/material-gate";
import MaterialLibrary from "@/features/materials/components/material-library";
import { useUploadableSubjects } from "@/features/materials/components/material-subjects";
import type { TeachingCourse } from "@/lib/teaching";

import { combinedRating, totalAttendances } from "../indicators";
import { useCourseOverview } from "../use-course-overview";
import CourseSessions from "./course-sessions";
import styles from "./workspace.module.css";
import {
  MonitorRoster,
  PanelSkeleton,
  StudentList,
  TopicRanking,
  WorkspaceFigures,
} from "./workspace-panels";

/** The library of the course's subject, with uploads when the teacher may publish there. */
function CourseMaterial({ course }: { course: TeachingCourse }) {
  // Same rule as the material page: only the subject's teachers in the current term publish.
  // Until that answer arrives (or if it fails) the library stays readable, just without uploads.
  const { state: uploadable } = useUploadableSubjects();
  const canUpload =
    uploadable.status === "ready" &&
    uploadable.subjects.some((subject) => subject.id === course.subject.id);

  return (
    <MaterialLibrary
      subject={{ id: course.subject.id, code: course.subject.code, name: course.subject.name }}
      canUpload={canUpload}
      audience={canUpload ? "uploader" : "student"}
    />
  );
}

/**
 * Everything about one of the teacher's courses on one screen: indicators, frequent
 * difficulties, monitors, students, the subject's material library and sessions. A notice
 * replaces the library while the administration keeps the material disabled. Container;
 * remount it per course.
 */
export default function CourseWorkspace({ course }: { course: TeachingCourse }) {
  const { overview, error, loading, retry } = useCourseOverview(course.id);

  return (
    <>
      <WorkspaceFigures
        course={course}
        attendances={overview ? totalAttendances(overview.students) : null}
        rating={overview ? combinedRating(overview.monitors.map((monitor) => monitor.rating)) : undefined}
      />

      {error && (
        <div className={styles.failure}>
          <Alert tone="error">{error}</Alert>
          <Button variant="ghost" size="sm" onClick={retry}>
            <Icon name="refresh" />
            Intentar de nuevo
          </Button>
        </div>
      )}

      {loading && (
        <p role="status" className="sr-only">
          Cargando el seguimiento de la materia…
        </p>
      )}

      <div className={styles.grid}>
        <div className={styles.primary}>
          {loading && <PanelSkeleton />}
          {overview && <TopicRanking topics={overview.topics} />}
        </div>
        <div className={styles.secondary}>
          {loading && (
            <>
              <PanelSkeleton />
              <PanelSkeleton />
            </>
          )}
          {overview && (
            <>
              <MonitorRoster monitors={overview.monitors} />
              <StudentList students={overview.students} />
            </>
          )}
        </div>
      </div>

      <section className={styles.material} aria-label="Material de la materia">
        <MaterialGate>
          <CourseMaterial course={course} />
        </MaterialGate>
      </section>

      <div className={styles.sessions}>
        <CourseSessions courseId={course.id} />
      </div>
    </>
  );
}
