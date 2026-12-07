import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MetricsPanel from "@/features/metrics/components/metrics-panel";
import { ApiError } from "@/lib/api-client";
import { listAllTerms, listSubjects } from "@/lib/catalog";
import {
  exportMetrics,
  getMetricsDashboard,
  listMonitorCompliance,
  type MetricsDashboard,
  type MonitorCompliance,
} from "@/lib/metrics";

const replace = vi.fn();
let searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/metricas",
  useSearchParams: () => searchParams,
}));
vi.mock("@/lib/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/catalog")>()),
  listAllTerms: vi.fn(),
  listSubjects: vi.fn(),
}));
vi.mock("@/lib/metrics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/metrics")>()),
  getMetricsDashboard: vi.fn(),
  listMonitorCompliance: vi.fn(),
  exportMetrics: vi.fn(),
}));
vi.mock("@/lib/download", () => ({ saveFile: vi.fn() }));

const CALCULO = { id: 4, code: "1000004", name: "Cálculo Diferencial" };
const QUIMICA = { id: 9, code: "1000024", name: "Química General" };

const DASHBOARD: MetricsDashboard = {
  term: { code: "2026-2", start_date: "2026-08-03", end_date: "2026-12-04", progress: 0.3 },
  subject: null,
  date_from: null,
  date_to: null,
  sessions: { total: 5, with_attendance: 4, only_no_show: 1 },
  students_attended: 3,
  reservations: {
    demand: 9,
    confirmed: 2,
    completed: 5,
    no_show: 2,
    cancelled: 1,
    attendance_rate: 71.4,
  },
  rating: { average: 4, count: 3, sufficient: true },
  hours: {
    committed: 19,
    fulfilled: 4.75,
    remaining: 14.25,
    expected: 5.7,
    scheduled: 1,
    compliance_pct: 25,
    unrecorded_slots: 1,
    monitors: { total: 2, completed: 0, on_track: 1, behind: 1 },
  },
  demand_by_subject: [
    {
      subject: CALCULO,
      demand: 6,
      confirmed: 1,
      completed: 3,
      no_show: 2,
      cancelled: 1,
      sessions: 3,
      students_attended: 2,
      monitors: 1,
    },
  ],
  peak_hours: [{ weekday: 0, hour: 10, demand: 3 }],
};

function complianceRow(overrides: Partial<MonitorCompliance>): MonitorCompliance {
  return {
    monitor: { id: "m1", full_name: "Sofía Díaz", email: "sofia.diaz@unal.edu.co" },
    subject: CALCULO,
    term: "2026-2",
    committed_hours: 10,
    fulfilled_hours: 2.75,
    remaining_hours: 7.25,
    expected_hours: 3,
    scheduled_hours: 1,
    compliance_pct: 27.5,
    status: "BEHIND",
    session_count: 3,
    students_attended: 2,
    unrecorded_slots: 0,
    rating: { average: 4.5, count: 2, sufficient: true },
    ...overrides,
  };
}

const SOFIA = complianceRow({});
const ROSA = complianceRow({
  monitor: { id: "m2", full_name: "Rosa Mejía", email: "rosa.mejia@unal.edu.co" },
  subject: QUIMICA,
  committed_hours: 6,
  fulfilled_hours: 6,
  remaining_hours: 0,
  expected_hours: 1.8,
  compliance_pct: 100,
  status: "ON_TRACK",
  unrecorded_slots: 1,
  rating: { average: null, count: 1, sufficient: false },
});

function renderPanel() {
  render(<MetricsPanel />);
}

describe("MetricsPanel (FASE-09)", () => {
  beforeEach(() => {
    searchParams = new URLSearchParams();
    vi.mocked(listAllTerms).mockResolvedValue([
      { id: 2, code: "2026-2", start_date: "2026-08-03", end_date: "2026-12-04" },
      { id: 1, code: "2026-1", start_date: "2026-02-02", end_date: "2026-06-05" },
    ]);
    vi.mocked(listSubjects).mockResolvedValue({
      count: 2,
      next: null,
      previous: null,
      results: [CALCULO, QUIMICA] as never,
    });
    vi.mocked(getMetricsDashboard).mockResolvedValue(DASHBOARD);
    vi.mocked(listMonitorCompliance).mockResolvedValue([SOFIA, ROSA]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows the six metrics of the current term", async () => {
    renderPanel();

    const band = await screen.findByRole("region", { name: "Indicadores del período" });
    expect(within(band).getByText("Monitorías realizadas").nextSibling).toHaveTextContent("5");
    expect(within(band).getByText("4 con asistencia · 1 solo inasistencia")).toBeInTheDocument();
    expect(within(band).getByText("Estudiantes atendidos").nextSibling).toHaveTextContent("3");
    expect(within(band).getByText("Demanda").nextSibling).toHaveTextContent("9");
    expect(within(band).getByText("Valoración promedio").nextSibling).toHaveTextContent("4,0");
    expect(within(band).getByText("Horas cumplidas").nextSibling).toHaveTextContent("4,75 h");
    expect(within(band).getByText("de 19 h comprometidas · 25 %")).toBeInTheDocument();
    expect(within(band).getByText("Horas faltantes").nextSibling).toHaveTextContent("14,25 h");
    expect(screen.getByText(/30 % del período transcurrido/)).toBeInTheDocument();
    expect(getMetricsDashboard).toHaveBeenCalledWith(
      { term: null, subject: null, dateFrom: null, dateTo: null },
      expect.any(AbortSignal),
    );
  });

  it("lists each monitor's committed, fulfilled and remaining hours", async () => {
    renderPanel();

    const table = await screen.findByRole("table", { name: /Cumplimiento de horas/ });
    const sofia = within(table).getByRole("row", { name: /Sofía Díaz/ });
    expect(within(sofia).getByText("10 h")).toBeInTheDocument();
    expect(within(sofia).getByText("2,75 h")).toBeInTheDocument();
    expect(within(sofia).getByText("7,25 h")).toBeInTheDocument();
    expect(within(sofia).getByText("Atrasado")).toBeInTheDocument();
    expect(within(sofia).getByText("27,5 %")).toBeInTheDocument();
    const rosa = within(table).getByRole("row", { name: /Rosa Mejía/ });
    expect(within(rosa).getByText("Sin datos suficientes")).toBeInTheDocument();
  });

  it("warns about finished slots whose session was never recorded", async () => {
    renderPanel();

    expect(
      await screen.findByText(/1 franja terminada con reservas y sin sesión registrada/),
    ).toBeInTheDocument();
  });

  it("filters the monitors by compliance status", async () => {
    renderPanel();
    await screen.findByRole("row", { name: /Sofía Díaz/ });

    fireEvent.click(screen.getByRole("button", { name: "Atrasados 1" }));

    expect(screen.getByRole("button", { name: "Atrasados 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("row", { name: /Sofía Díaz/ })).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: /Rosa Mejía/ })).not.toBeInTheDocument();
  });

  it("recomputes everything for a subject and keeps it in the URL", async () => {
    renderPanel();
    await screen.findByRole("row", { name: /Sofía Díaz/ });
    await screen.findByRole("option", { name: "1000004 · Cálculo Diferencial" });

    fireEvent.change(screen.getByLabelText("Asignatura"), { target: { value: "4" } });

    await waitFor(() =>
      expect(getMetricsDashboard).toHaveBeenLastCalledWith(
        { term: null, subject: 4, dateFrom: null, dateTo: null },
        expect.any(AbortSignal),
      ),
    );
    expect(listMonitorCompliance).toHaveBeenLastCalledWith(
      { term: null, subject: 4, dateFrom: null, dateTo: null },
      expect.any(AbortSignal),
    );
    expect(replace).toHaveBeenLastCalledWith("/admin/metricas?asignatura=4", { scroll: false });
  });

  it("reads the filters from the URL", async () => {
    searchParams = new URLSearchParams("periodo=2026-1&desde=2026-02-01&hasta=2026-02-28");

    renderPanel();

    await waitFor(() =>
      expect(getMetricsDashboard).toHaveBeenCalledWith(
        { term: "2026-1", subject: null, dateFrom: "2026-02-01", dateTo: "2026-02-28" },
        expect.any(AbortSignal),
      ),
    );
  });

  it("does not ask for an inverted date range", async () => {
    renderPanel();
    await screen.findByRole("row", { name: /Sofía Díaz/ });
    vi.mocked(getMetricsDashboard).mockClear();

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-03-10" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-03-01" } });

    expect(
      await screen.findByText("La fecha final no puede ser anterior a la inicial."),
    ).toBeInTheDocument();
    await waitFor(() => expect(getMetricsDashboard).toHaveBeenCalledTimes(1));
    expect(getMetricsDashboard).toHaveBeenLastCalledWith(
      { term: null, subject: null, dateFrom: "2026-03-10", dateTo: null },
      expect.any(AbortSignal),
    );
  });

  it("shows demand by subject and the busiest hours", async () => {
    renderPanel();

    const demand = await screen.findByRole("table", { name: /Demanda por asignatura/ });
    expect(within(demand).getByRole("row", { name: /Cálculo Diferencial/ })).toHaveTextContent("6");
    expect(screen.getByLabelText("lunes 10:00: 3 reservas")).toBeInTheDocument();
  });

  it("says plainly when a period has no data", async () => {
    vi.mocked(getMetricsDashboard).mockResolvedValue({
      ...DASHBOARD,
      sessions: { total: 0, with_attendance: 0, only_no_show: 0 },
      students_attended: 0,
      rating: { average: null, count: 0, sufficient: false },
      demand_by_subject: [],
      peak_hours: [],
      hours: { ...DASHBOARD.hours, unrecorded_slots: 0 },
    });
    vi.mocked(listMonitorCompliance).mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText("No hay monitores asignados en este alcance.")).toBeInTheDocument();
    expect(screen.getByText("No hay reservas en este alcance.")).toBeInTheDocument();
    const band = screen.getByRole("region", { name: "Indicadores del período" });
    expect(within(band).getByText("Valoración promedio").nextSibling).toHaveTextContent("—");
  });

  it("offers a retry when the metrics fail to load", async () => {
    vi.mocked(getMetricsDashboard).mockRejectedValueOnce(new ApiError(500, "Falló", { detail: "Falló el servidor." }));

    renderPanel();

    expect(await screen.findByText("Falló el servidor.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(await screen.findByRole("row", { name: /Sofía Díaz/ })).toBeInTheDocument();
  });

  it("exports the current view to Excel", async () => {
    vi.mocked(exportMetrics).mockResolvedValue({ blob: new Blob(["x"]), filename: "m.xlsx" });
    renderPanel();
    await screen.findByRole("row", { name: /Sofía Díaz/ });

    fireEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));

    await waitFor(() =>
      expect(exportMetrics).toHaveBeenCalledWith({
        term: null,
        subject: null,
        dateFrom: null,
        dateTo: null,
      }),
    );
  });

  it("explains how every figure is computed", async () => {
    renderPanel();
    await screen.findByRole("row", { name: /Sofía Díaz/ });

    expect(screen.getByText("¿Cómo se calcula cada cifra?")).toBeInTheDocument();
  });
});
