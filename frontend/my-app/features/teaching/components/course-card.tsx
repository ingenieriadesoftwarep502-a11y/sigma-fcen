import Link from "next/link";

// Same card as the catalog's subjects, so a subject looks alike wherever it is listed.
import card from "@/features/catalog/components/subject-card.module.css";
import { monitorsLabel } from "@/features/catalog/labels";
import type { TeachingCourse } from "@/lib/teaching";

import { sessionCountLabel } from "../labels";

/**
 * One of the teacher's courses as a card: what it is and how active it has been. The whole
 * card links into the course's workspace. Presentational.
 */
export default function CourseCard({ course, href }: { course: TeachingCourse; href: string }) {
  const hasMonitors = course.monitor_count > 0;

  return (
    <article className={card.card}>
      <p className={card.meta}>
        <span className={card.code}>{course.subject.code}</span>
        <span aria-hidden="true">·</span>
        <span>{`Grupo ${course.group}`}</span>
      </p>
      <h2 className={card.name}>
        <Link
          href={href}
          className={card.link}
          aria-label={`${course.subject.name} · Grupo ${course.group}`}
        >
          {course.subject.name}
        </Link>
      </h2>
      <p className={card.department}>
        {`Período ${course.term} · ${sessionCountLabel(course.session_count)}`}
      </p>
      <p className={card.monitors} data-available={hasMonitors}>
        {monitorsLabel(course.monitor_count)}
      </p>
    </article>
  );
}
