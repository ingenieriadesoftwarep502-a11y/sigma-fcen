"use client";

import { useEffect, useState } from "react";

import { requestErrorMessage } from "@/lib/api-client";
import { getMonitorRating, type MonitorRating } from "@/lib/evaluations";
import {
  type FrequentTopic,
  listCourseMonitors,
  listCourseStudents,
  listFrequentTopics,
  type TeachingMonitor,
  type TeachingStudent,
} from "@/lib/teaching";

/** A monitor of the course with their public rating; null when it could not be read. */
export type RatedMonitor = TeachingMonitor & { rating: MonitorRating | null };

export type CourseOverview = {
  topics: FrequentTopic[];
  monitors: RatedMonitor[];
  students: TeachingStudent[];
};

type State =
  | { status: "loading"; attempt: number }
  | { status: "ready"; attempt: number; data: CourseOverview }
  | { status: "error"; attempt: number; message: string };

/** A rating that fails to load only leaves that monitor without one. */
function ratingOrNull(monitorId: string, signal: AbortSignal): Promise<MonitorRating | null> {
  return getMonitorRating(monitorId, signal).catch(() => null);
}

/**
 * The frequent topics (RF-083), monitors (RF-080) with their rating (RF-063) and students who
 * attended (RF-082) of one course. The server filters every list by `courseId`.
 */
export function useCourseOverview(courseId: number) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading", attempt: 0 });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      listFrequentTopics(courseId, signal),
      listCourseMonitors(courseId, signal).then((monitors) =>
        Promise.all(
          monitors.map(async (monitor) => ({
            ...monitor,
            rating: await ratingOrNull(monitor.id, signal),
          })),
        ),
      ),
      listCourseStudents(courseId, signal),
    ]).then(
      ([topics, monitors, students]) => {
        if (!signal.aborted) {
          setState({ status: "ready", attempt, data: { topics, monitors, students: students.results } });
        }
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState({ status: "error", attempt, message: requestErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [courseId, attempt]);

  const settled = state.attempt === attempt && state.status !== "loading";
  return {
    overview: settled && state.status === "ready" ? state.data : null,
    error: settled && state.status === "error" ? state.message : null,
    loading: !settled,
    retry: () => setAttempt((current) => current + 1),
  };
}
