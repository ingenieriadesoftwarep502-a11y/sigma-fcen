/**
 * The workspace's derived indicators, computed only from what the teaching and evaluation
 * endpoints already return. The API stays the source of every figure.
 */

import type { MonitorRating } from "@/lib/evaluations";
import type { TeachingStudent } from "@/lib/teaching";

/** Every attendance of the course: each student's attended sessions, added up (RF-082). */
export function totalAttendances(students: readonly TeachingStudent[]): number {
  return students.reduce((sum, student) => sum + student.session_count, 0);
}

/** Students per session on average; null before the first session. */
export function attendancePerSession(attendances: number, sessions: number): number | null {
  return sessions > 0 ? attendances / sessions : null;
}

export type CombinedRating = { average: number; count: number };

/**
 * The monitors' published averages (RF-063) weighted by their number of evaluations; null
 * when none is published yet (RN-007.5). Unavailable ratings are passed as null.
 */
export function combinedRating(ratings: readonly (MonitorRating | null)[]): CombinedRating | null {
  let weighted = 0;
  let count = 0;
  for (const rating of ratings) {
    if (!rating?.published || rating.average === null || !rating.evaluation_count) continue;
    weighted += rating.average * rating.evaluation_count;
    count += rating.evaluation_count;
  }
  return count > 0 ? { average: weighted / count, count } : null;
}
