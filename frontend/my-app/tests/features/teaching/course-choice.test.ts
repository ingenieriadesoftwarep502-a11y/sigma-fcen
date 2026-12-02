import { describe, expect, it } from "vitest";

import { openCourse, parseCourseId } from "@/features/teaching/course-choice";

import { ALGEBRA_COURSE, teachingCourse } from "./fixtures";

const CALCULO = teachingCourse();

describe("openCourse", () => {
  const courses = [CALCULO, ALGEBRA_COURSE];

  it("opens the course a link asked for", () => {
    expect(openCourse(courses, 11)).toBe(ALGEBRA_COURSE);
  });

  it("opens nothing when none was asked for", () => {
    expect(openCourse(courses, null)).toBeNull();
  });

  it("opens nothing when the one asked for is not there", () => {
    expect(openCourse(courses, 99)).toBeNull();
  });

  it("does not open a lone course by itself", () => {
    expect(openCourse([CALCULO], null)).toBeNull();
    expect(openCourse([CALCULO], 99)).toBeNull();
    expect(openCourse([CALCULO], 10)).toBe(CALCULO);
  });

  it("has nothing to open without courses", () => {
    expect(openCourse([], 10)).toBeNull();
  });
});

describe("parseCourseId", () => {
  it("reads a positive integer id", () => {
    expect(parseCourseId("11")).toBe(11);
  });

  it("ignores anything else", () => {
    expect(parseCourseId(null)).toBeNull();
    expect(parseCourseId("")).toBeNull();
    expect(parseCourseId("abc")).toBeNull();
    expect(parseCourseId("-3")).toBeNull();
    expect(parseCourseId("1.5")).toBeNull();
  });
});
