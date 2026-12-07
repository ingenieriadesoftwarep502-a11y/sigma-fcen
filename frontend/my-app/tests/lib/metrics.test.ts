import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  exportMetrics,
  getMetricsDashboard,
  listMonitorCompliance,
  listMyCompliance,
  NO_METRICS_FILTERS,
} from "@/lib/metrics";

const BASE_URL = "http://api.test/api/v1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("administrative metrics API (FASE-09)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  function requestedUrls(): string[] {
    return fetchMock.mock.calls.map(([url]) => String(url));
  }

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", BASE_URL);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse([])));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("reads the dashboard of the current term when no filter is set", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ students_attended: 3 }));

    expect(await getMetricsDashboard(NO_METRICS_FILTERS)).toEqual({ students_attended: 3 });
    expect(requestedUrls()).toEqual([`${BASE_URL}/analytics/dashboard/`]);
  });

  it("sends the term, subject and dates the server filters by", async () => {
    await getMetricsDashboard({
      term: "2026-1",
      subject: 4,
      dateFrom: "2026-02-01",
      dateTo: "2026-02-28",
    });

    expect(requestedUrls()).toEqual([
      `${BASE_URL}/analytics/dashboard/?term=2026-1&subject=4&date_from=2026-02-01&date_to=2026-02-28`,
    ]);
  });

  it("lists the compliance of the term and subject; dates never apply to it", async () => {
    await listMonitorCompliance({ ...NO_METRICS_FILTERS, term: "2026-2", dateFrom: "2026-09-01" });

    expect(requestedUrls()).toEqual([`${BASE_URL}/analytics/compliance/?term=2026-2`]);
  });

  it("downloads the workbook under the name the server suggests", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Blob(["xlsx"]), {
        headers: { "Content-Disposition": 'attachment; filename="metricas-2026-2-20261202.xlsx"' },
      }),
    );

    const file = await exportMetrics({ ...NO_METRICS_FILTERS, subject: 4 });

    expect(file.filename).toBe("metricas-2026-2-20261202.xlsx");
    expect(requestedUrls()).toEqual([`${BASE_URL}/analytics/export/?subject=4`]);
  });

  it("falls back to a generic name when the server suggests none", async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Blob(["xlsx"])));

    expect((await exportMetrics(NO_METRICS_FILTERS)).filename).toBe("metricas.xlsx");
  });

  it("reads the monitor's own compliance of a term, or of the current one (RF-093)", async () => {
    await listMyCompliance("2026-1");
    await listMyCompliance(null);

    expect(requestedUrls()).toEqual([
      `${BASE_URL}/analytics/compliance/mine/?term=2026-1`,
      `${BASE_URL}/analytics/compliance/mine/`,
    ]);
  });
});
