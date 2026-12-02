import { describe, expect, it } from "vitest";

import {
  attendancePerSession,
  combinedRating,
  totalAttendances,
} from "@/features/teaching/indicators";
import type { MonitorRating } from "@/lib/evaluations";

import { teachingStudent } from "./fixtures";

function rating(overrides: Partial<MonitorRating> = {}): MonitorRating {
  return {
    monitor: { id: "m-1", full_name: "Sofía Díaz" },
    published: true,
    average: 4.5,
    evaluation_count: 4,
    minimum_evaluations: 2,
    ...overrides,
  };
}

describe("totalAttendances", () => {
  it("adds up every student's attended sessions", () => {
    expect(
      totalAttendances([
        teachingStudent({ session_count: 3 }),
        teachingStudent({ session_count: 1 }),
      ]),
    ).toBe(4);
  });

  it("is zero when nobody attended", () => {
    expect(totalAttendances([])).toBe(0);
  });
});

describe("attendancePerSession", () => {
  it("averages the attendances over the sessions held", () => {
    expect(attendancePerSession(9, 6)).toBe(1.5);
  });

  it("has no value before the first session", () => {
    expect(attendancePerSession(0, 0)).toBeNull();
  });
});

describe("combinedRating", () => {
  it("weights each published average by its number of evaluations", () => {
    expect(
      combinedRating([
        rating({ average: 5, evaluation_count: 3 }),
        rating({ average: 3, evaluation_count: 1 }),
      ]),
    ).toEqual({ average: 4.5, count: 4 });
  });

  it("leaves out unpublished and unavailable ratings", () => {
    expect(
      combinedRating([
        rating({ average: 4, evaluation_count: 2 }),
        rating({ published: false, average: null, evaluation_count: null }),
        null,
      ]),
    ).toEqual({ average: 4, count: 2 });
  });

  it("has no value without a published rating", () => {
    expect(combinedRating([null, rating({ published: false, average: null })])).toBeNull();
    expect(combinedRating([])).toBeNull();
  });
});
