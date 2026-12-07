import { describe, expect, it } from "vitest";

import {
  filtersFromParams,
  hasNarrowing,
  paramsFromFilters,
} from "@/features/metrics/filters";
import {
  buildHeatmap,
  formatHours,
  formatPercent,
  progressMarks,
  STATUS_LABELS,
} from "@/features/metrics/format";
import { NO_METRICS_FILTERS } from "@/lib/metrics";

describe("metrics filters in the URL", () => {
  it("round-trips every filter with Spanish parameter names", () => {
    const filters = { term: "2026-1", subject: 4, dateFrom: "2026-02-01", dateTo: "2026-02-28" };

    const params = paramsFromFilters(filters);

    expect(params.toString()).toBe(
      "periodo=2026-1&asignatura=4&desde=2026-02-01&hasta=2026-02-28",
    );
    expect(filtersFromParams(params)).toEqual(filters);
  });

  it("ignores malformed values instead of sending them", () => {
    const params = new URLSearchParams("periodo=xx&asignatura=abc&desde=ayer&hasta=2026-13-45");

    expect(filtersFromParams(params)).toEqual(NO_METRICS_FILTERS);
  });

  it("knows when the view is narrowed beyond a whole term", () => {
    expect(hasNarrowing(NO_METRICS_FILTERS)).toBe(false);
    expect(hasNarrowing({ ...NO_METRICS_FILTERS, term: "2026-1" })).toBe(false);
    expect(hasNarrowing({ ...NO_METRICS_FILTERS, subject: 3 })).toBe(true);
    expect(hasNarrowing({ ...NO_METRICS_FILTERS, dateTo: "2026-02-01" })).toBe(true);
  });
});

describe("metrics formatting", () => {
  it("shows hours with up to two decimals in Colombian Spanish", () => {
    expect(formatHours(2.75)).toBe("2,75 h");
    expect(formatHours(10)).toBe("10 h");
    expect(formatHours(0)).toBe("0 h");
  });

  it("shows percentages with up to one decimal", () => {
    expect(formatPercent(27.5)).toBe("27,5 %");
    expect(formatPercent(100)).toBe("100 %");
  });

  it("labels every compliance status in Spanish", () => {
    expect(STATUS_LABELS).toEqual({
      BEHIND: "Atrasado",
      ON_TRACK: "Al día",
      COMPLETED: "Cumplido",
    });
  });

  it("places the fulfilled bar and the expected mark on the same 0–100 scale", () => {
    // 2.75 of 10 h fulfilled, 3 h expected.
    expect(progressMarks({ committed: 10, fulfilled: 2.75, expected: 3 })).toEqual({
      fulfilled: 27.5,
      expected: 30,
    });
    // Over-achievers fill the bar without overflowing it.
    expect(progressMarks({ committed: 1, fulfilled: 1.5, expected: 0.3 }).fulfilled).toBe(100);
    expect(progressMarks({ committed: 0, fulfilled: 0, expected: 0 })).toEqual({
      fulfilled: 0,
      expected: 0,
    });
  });
});

describe("peak hours heatmap", () => {
  it("spans Monday to Saturday and the hours with demand, with each cell's share", () => {
    const heatmap = buildHeatmap([
      { weekday: 0, hour: 10, demand: 4 },
      { weekday: 2, hour: 14, demand: 1 },
    ]);

    expect(heatmap.days.map((day) => day.label)).toEqual([
      "Lun",
      "Mar",
      "Mié",
      "Jue",
      "Vie",
      "Sáb",
    ]);
    expect(heatmap.hours).toEqual([10, 11, 12, 13, 14]);
    expect(heatmap.max).toBe(4);
    expect(heatmap.demandAt(0, 10)).toBe(4);
    expect(heatmap.demandAt(1, 10)).toBe(0);
  });

  it("adds Sunday only when there is demand on Sundays", () => {
    const heatmap = buildHeatmap([{ weekday: 6, hour: 9, demand: 2 }]);

    expect(heatmap.days.at(-1)?.label).toBe("Dom");
  });

  it("is empty without demand", () => {
    expect(buildHeatmap([]).hours).toEqual([]);
  });
});
