/**
 * Which of the teacher's courses the workspace opens: only the one a link names (a card, a
 * saved link). Without it, the teacher picks one from the cards, even when there is only one.
 */

import { SUBJECT_WORKSPACE_PATH } from "@/lib/auth";
import type { TeachingCourse } from "@/lib/teaching";

export function parseCourseId(value: string | null): number | null {
  const id = Number(value);
  return value && Number.isInteger(id) && id > 0 ? id : null;
}

export function openCourse(
  courses: readonly TeachingCourse[],
  requested: number | null,
): TeachingCourse | null {
  return courses.find((course) => course.id === requested) ?? null;
}

/** The workspace address for a term (its cards) or, with `course`, one of its courses. */
export function workspacePath(term: string | null, course: number | null = null): string {
  const params = new URLSearchParams();
  if (term) params.set("periodo", term);
  if (course !== null) params.set("curso", String(course));
  const query = params.toString();
  return query ? `${SUBJECT_WORKSPACE_PATH}?${query}` : SUBJECT_WORKSPACE_PATH;
}
