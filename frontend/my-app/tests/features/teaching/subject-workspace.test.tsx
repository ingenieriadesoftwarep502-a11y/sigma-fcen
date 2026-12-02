import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import SubjectWorkspace from "@/features/teaching/components/subject-workspace";
import { ApiError } from "@/lib/api-client";
import { getCurrentUser } from "@/lib/auth";
import { getCurrentTerm, listAllTerms } from "@/lib/catalog";
import { getMonitorRating, type MonitorRating } from "@/lib/evaluations";
import { getMaterialSettings, listMaterials, listUploadableSubjects } from "@/lib/materials";
import {
  listCourseMonitors,
  listCourseSessions,
  listCourseStudents,
  listFrequentTopics,
  listTeachingCourses,
} from "@/lib/teaching";

import { pageOf } from "../availability/fixtures";
import { documentOf, UPLOADABLE, videoOf } from "../materials/fixtures";
import {
  ALGEBRA_COURSE,
  frequentTopic,
  teachingCourse,
  teachingMonitor,
  teachingSession,
  teachingStudent,
} from "./fixtures";

const replace = vi.fn();
let searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/mi-materia",
  useSearchParams: () => searchParams,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/catalog")>()),
  listAllTerms: vi.fn(),
  getCurrentTerm: vi.fn(),
}));
vi.mock("@/lib/evaluations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/evaluations")>()),
  getMonitorRating: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  listMaterials: vi.fn(),
  listUploadableSubjects: vi.fn(),
  getMaterialSettings: vi.fn(),
}));
vi.mock("@/lib/teaching", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/teaching")>()),
  listTeachingCourses: vi.fn(),
  listCourseMonitors: vi.fn(),
  listCourseStudents: vi.fn(),
  listFrequentTopics: vi.fn(),
  listCourseSessions: vi.fn(),
}));

const USER_ID = "3f0c2b1e-0000-4000-8000-000000000001";
const TERM_2 = { id: 2, code: "2026-2", start_date: "2026-08-01", end_date: "2026-12-10" };
const TERM_1 = { id: 1, code: "2026-1", start_date: "2026-02-01", end_date: "2026-06-10" };
const CALCULO = teachingCourse();

const RATING: MonitorRating = {
  monitor: { id: "m-1", full_name: "Sofía Díaz" },
  published: true,
  average: 4.5,
  evaluation_count: 6,
  minimum_evaluations: 2,
};

const sessionsMock = vi.mocked(listCourseSessions);
const materialsMock = vi.mocked(listMaterials);
const uploadableMock = vi.mocked(listUploadableSubjects);
/** The teacher may publish into Cálculo (subject 1) in the current term. */
const CALCULO_UPLOADABLE = { ...UPLOADABLE, id: 1, name: "Cálculo Diferencial", roles: ["TEACHER"] };

function renderWorkspace({ materialEnabled }: { materialEnabled?: boolean } = {}) {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: USER_ID,
    email: "laura.rojas@unal.edu.co",
    first_name: "Laura",
    last_name: "Rojas",
    roles: ["TEACHER"],
  });
  if (materialEnabled === undefined) {
    render(
      <SessionProvider>
        <SubjectWorkspace />
      </SessionProvider>,
    );
    return;
  }
  vi.mocked(getMaterialSettings).mockResolvedValue({ enabled: materialEnabled, updated_at: null });
  render(
    <SessionProvider>
      <MaterialSwitchProvider>
        <SubjectWorkspace />
      </MaterialSwitchProvider>
    </SessionProvider>,
  );
}

function figure(region: HTMLElement, label: string): HTMLElement {
  return within(region).getByText(label).closest("div")!;
}

describe("SubjectWorkspace", () => {
  beforeEach(() => {
    // The teacher entered Cálculo from its card.
    searchParams = new URLSearchParams("curso=10");
    vi.mocked(listAllTerms).mockResolvedValue([TERM_2, TERM_1]);
    vi.mocked(getCurrentTerm).mockResolvedValue(TERM_2);
    vi.mocked(listTeachingCourses).mockResolvedValue([CALCULO]);
    vi.mocked(listCourseMonitors).mockResolvedValue([teachingMonitor()]);
    vi.mocked(listCourseStudents).mockResolvedValue(
      pageOf([teachingStudent(), teachingStudent({ full_name: "Luis Gómez", session_count: 1 })]),
    );
    vi.mocked(listFrequentTopics).mockResolvedValue([
      frequentTopic(),
      frequentTopic({ id: "t-2", name: "Derivadas", session_count: 4 }),
    ]);
    vi.mocked(getMonitorRating).mockResolvedValue(RATING);
    sessionsMock.mockResolvedValue(pageOf([teachingSession()]));
    uploadableMock.mockResolvedValue([CALCULO_UPLOADABLE]);
    materialsMock.mockImplementation((_subject, kind) =>
      Promise.resolve(
        kind === "DOCUMENT"
          ? pageOf([documentOf({ title: "Taller 1", created_at: "2026-10-18T15:00:00Z" })], 2)
          : pageOf([videoOf({ title: "Clase grabada", created_at: "2026-10-20T15:00:00Z" })]),
      ),
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("opens the subject its card links to", async () => {
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Cálculo Diferencial" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1000004")).toBeInTheDocument();
    expect(screen.getByText("Grupo 1")).toBeInTheDocument();
    expect(listTeachingCourses).toHaveBeenCalledWith(null, expect.any(AbortSignal));
    expect(screen.queryByRole("combobox", { name: "Materia" })).not.toBeInTheDocument();
  });

  it("leads back to the cards even with a single subject", async () => {
    renderWorkspace();

    await screen.findByRole("heading", { level: 1, name: "Cálculo Diferencial" });
    expect(screen.getByRole("link", { name: "Mis materias" })).toHaveAttribute(
      "href",
      "/mi-materia",
    );
    expect(screen.queryByRole("list", { name: "Tus materias" })).not.toBeInTheDocument();
  });

  it("lists a single subject as a card too, without opening it", async () => {
    searchParams = new URLSearchParams();
    renderWorkspace();

    const cards = await screen.findByRole("list", { name: "Tus materias" });
    expect(within(cards).getByRole("link", { name: "Cálculo Diferencial · Grupo 1" })).toHaveAttribute(
      "href",
      "/mi-materia?curso=10",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Mis materias" })).toBeInTheDocument();
    expect(listCourseMonitors).not.toHaveBeenCalled();
  });

  it("shows the subject's indicators at a glance", async () => {
    renderWorkspace();

    const figures = await screen.findByRole("region", { name: "Indicadores de la materia" });
    expect(figure(figures, "Sesiones realizadas")).toHaveTextContent("24");
    expect(figure(figures, "Estudiantes atendidos")).toHaveTextContent("18");
    // 3 + 1 attended sessions across the two students, over 24 sessions.
    expect(await within(figures).findByText("4")).toBeInTheDocument();
    expect(figure(figures, "Asistencias")).toHaveTextContent("0,2 por sesión en promedio");
    expect(await within(figures).findByText("4,5")).toBeInTheDocument();
    expect(figure(figures, "Valoración de monitores")).toHaveTextContent("6 evaluaciones");
  });

  it("says when the monitors' rating cannot be published yet", async () => {
    vi.mocked(getMonitorRating).mockResolvedValue({
      ...RATING,
      published: false,
      average: null,
      evaluation_count: null,
    });
    renderWorkspace();

    const figures = await screen.findByRole("region", { name: "Indicadores de la materia" });
    expect(await within(figures).findByText("Sin datos suficientes")).toBeInTheDocument();
  });

  it("asks the server for the chosen course only", async () => {
    renderWorkspace();

    await screen.findByRole("region", { name: "Indicadores de la materia" });
    await waitFor(() => expect(listCourseMonitors).toHaveBeenCalledWith(10, expect.anything()));
    expect(listCourseStudents).toHaveBeenCalledWith(10, expect.anything());
    expect(listFrequentTopics).toHaveBeenCalledWith(10, expect.anything());
    expect(getMonitorRating).toHaveBeenCalledWith("m-1", expect.anything());
    expect(materialsMock).toHaveBeenCalledWith(1, "DOCUMENT", 1, expect.anything());
    expect(materialsMock).toHaveBeenCalledWith(1, "VIDEO", 1, expect.anything());
    expect(sessionsMock).toHaveBeenCalledWith(
      1,
      { course: 10, dateFrom: null, dateTo: null },
      expect.anything(),
    );
  });

  it("ranks the frequent difficulties, most repeated first (RF-083)", async () => {
    renderWorkspace();

    const topics = await screen.findByRole("list", { name: "Dificultades frecuentes" });
    const items = within(topics).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Límites laterales");
    expect(items[0]).toHaveTextContent("9 sesiones");
    expect(items[1]).toHaveTextContent("Derivadas");
  });

  it("lists the assigned monitors with their hours, sessions and rating", async () => {
    renderWorkspace();

    const monitors = await screen.findByRole("list", { name: "Monitores de la materia" });
    expect(within(monitors).getByText("Sofía Díaz")).toBeInTheDocument();
    expect(within(monitors).getByRole("link", { name: "sofia.diaz@unal.edu.co" })).toHaveAttribute(
      "href",
      "mailto:sofia.diaz@unal.edu.co",
    );
    expect(monitors).toHaveTextContent("6 h");
    expect(monitors).toHaveTextContent("24 sesiones");
    expect(monitors).toHaveTextContent("4,5 de 5");
  });

  it("lists the students who attended", async () => {
    renderWorkspace();

    const students = await screen.findByRole("list", { name: "Estudiantes atendidos" });
    expect(within(students).getAllByRole("listitem")).toHaveLength(2);
    expect(students).toHaveTextContent("Ana Pérez");
    expect(students).toHaveTextContent("1 sesión");
  });

  it("replaces the material library with a notice while the module is disabled", async () => {
    renderWorkspace({ materialEnabled: false });

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(
      await within(material).findByText("El material está deshabilitado por la administración."),
    ).toBeInTheDocument();
    expect(within(material).queryByRole("tab", { name: /Documentos/ })).toBeNull();
    expect(materialsMock).not.toHaveBeenCalled();
    expect(uploadableMock).not.toHaveBeenCalled();
    // The rest of the workspace stays.
    expect(screen.getByRole("region", { name: "Indicadores de la materia" })).toBeInTheDocument();
  });

  it("keeps the material library when the module is enabled", async () => {
    renderWorkspace({ materialEnabled: true });

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(
      await within(material).findByRole("tab", { name: "Documentos · 2" }),
    ).toBeInTheDocument();
  });

  it("holds the subject's whole material library, without leaving the page", async () => {
    renderWorkspace();

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(
      await within(material).findByRole("tab", { name: "Documentos · 2" }),
    ).toBeInTheDocument();
    expect(within(material).getByRole("tab", { name: "Videos · 1" })).toBeInTheDocument();
    const documents = await within(material).findByRole("list", {
      name: "Documentos de Cálculo Diferencial",
    });
    expect(documents).toHaveTextContent("Taller 1");
    expect(within(material).queryByRole("link", { name: "Gestionar material" })).toBeNull();
  });

  it("lets the teacher publish when the subject is theirs this term", async () => {
    renderWorkspace();

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(
      await within(material).findByRole("button", { name: "Subir documento" }),
    ).toBeInTheDocument();
    expect(within(material).getByRole("button", { name: "Agregar video" })).toBeInTheDocument();
  });

  it("shows the material read-only when the teacher cannot publish into the subject", async () => {
    uploadableMock.mockResolvedValue([{ ...CALCULO_UPLOADABLE, id: 2 }]);
    renderWorkspace();

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    await within(material).findByRole("list", { name: "Documentos de Cálculo Diferencial" });
    await waitFor(() => expect(uploadableMock).toHaveBeenCalled());
    expect(within(material).queryByRole("button", { name: "Subir documento" })).toBeNull();
    expect(within(material).queryByRole("button", { name: "Agregar video" })).toBeNull();
  });

  it("still shows the material when the publishing rights cannot be read", async () => {
    uploadableMock.mockRejectedValue(new ApiError(500, "Server Error", null));
    renderWorkspace();

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(
      await within(material).findByRole("list", { name: "Documentos de Cálculo Diferencial" }),
    ).toHaveTextContent("Taller 1");
    expect(within(material).queryByRole("button", { name: "Subir documento" })).toBeNull();
  });

  it("keeps the rest of the workspace when the material cannot load", async () => {
    materialsMock.mockRejectedValue(new ApiError(500, "Server Error", null));
    renderWorkspace();

    const material = await screen.findByRole("region", { name: "Material de la materia" });
    expect(await within(material).findByRole("button", { name: "Intentar de nuevo" })).toBeVisible();
    expect(await screen.findByRole("list", { name: "Monitores de la materia" })).toBeInTheDocument();
  });

  it("shows empty sections for a subject without activity (T-08.7)", async () => {
    searchParams = new URLSearchParams("curso=11");
    vi.mocked(listTeachingCourses).mockResolvedValue([ALGEBRA_COURSE]);
    vi.mocked(listCourseMonitors).mockResolvedValue([]);
    vi.mocked(listCourseStudents).mockResolvedValue(pageOf([]));
    vi.mocked(listFrequentTopics).mockResolvedValue([]);
    sessionsMock.mockResolvedValue(pageOf([]));
    materialsMock.mockResolvedValue(pageOf([]));
    renderWorkspace();

    expect(
      await screen.findByText("Aún no hay temas registrados en las sesiones de esta materia."),
    ).toBeInTheDocument();
    expect(screen.getByText("Aún no hay monitores asignados a esta materia.")).toBeInTheDocument();
    expect(screen.getByText("Ningún estudiante ha asistido todavía.")).toBeInTheDocument();
    expect(
      await screen.findByText("Todavía no hay documentos en esta asignatura."),
    ).toBeInTheDocument();
    expect(await screen.findByText("No hay sesiones registradas en este curso.")).toBeInTheDocument();
    expect(getMonitorRating).not.toHaveBeenCalled();
  });

  it("tells a teacher without subjects what to do", async () => {
    vi.mocked(listTeachingCourses).mockResolvedValue([]);
    renderWorkspace();

    expect(
      await screen.findByText("Aún no tienes una materia asignada en este período."),
    ).toBeInTheDocument();
    expect(listCourseMonitors).not.toHaveBeenCalled();
    expect(sessionsMock).not.toHaveBeenCalled();
  });

  it("shows a failure with a retry", async () => {
    vi.mocked(listTeachingCourses).mockRejectedValueOnce(
      new ApiError(403, "Forbidden", { detail: "Solo puedes consultar tus propios cursos." }),
    );
    renderWorkspace();

    expect(await screen.findByText("Solo puedes consultar tus propios cursos.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(
      await screen.findByRole("region", { name: "Indicadores de la materia" }),
    ).toBeInTheDocument();
  });

  it("changes term and reloads the subjects", async () => {
    renderWorkspace();
    await screen.findByRole("region", { name: "Indicadores de la materia" });

    fireEvent.change(await screen.findByRole("combobox", { name: "Período" }), {
      target: { value: "2026-1" },
    });

    await waitFor(() =>
      expect(listTeachingCourses).toHaveBeenLastCalledWith("2026-1", expect.any(AbortSignal)),
    );
    expect(replace).toHaveBeenLastCalledWith("/mi-materia?periodo=2026-1", { scroll: false });
  });
});

describe("SubjectWorkspace with several subjects", () => {
  beforeEach(() => {
    searchParams = new URLSearchParams();
    vi.mocked(listAllTerms).mockResolvedValue([TERM_2]);
    vi.mocked(getCurrentTerm).mockResolvedValue(TERM_2);
    vi.mocked(listTeachingCourses).mockResolvedValue([CALCULO, ALGEBRA_COURSE]);
    vi.mocked(listCourseMonitors).mockResolvedValue([]);
    vi.mocked(listCourseStudents).mockResolvedValue(pageOf([]));
    vi.mocked(listFrequentTopics).mockResolvedValue([]);
    sessionsMock.mockResolvedValue(pageOf([]));
    materialsMock.mockResolvedValue(pageOf([]));
    uploadableMock.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("lists the subjects as cards instead of opening one", async () => {
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Mis materias" }),
    ).toBeInTheDocument();
    const cards = screen.getByRole("list", { name: "Tus materias" });
    const items = within(cards).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("1000004");
    expect(items[0]).toHaveTextContent("Grupo 1");
    expect(items[0]).toHaveTextContent("Período 2026-2");
    expect(items[0]).toHaveTextContent("1 monitor");
    expect(items[1]).toHaveTextContent("Sin monitores este período");
    expect(screen.queryByRole("combobox", { name: "Materia" })).not.toBeInTheDocument();
    expect(listCourseMonitors).not.toHaveBeenCalled();
  });

  it("makes each whole card a link into its subject", async () => {
    renderWorkspace();

    const cards = await screen.findByRole("list", { name: "Tus materias" });
    const calculo = within(cards).getByRole("link", { name: "Cálculo Diferencial · Grupo 1" });
    expect(calculo).toHaveAttribute("href", "/mi-materia?curso=10");
    expect(within(cards).getAllByRole("link")).toHaveLength(2);
  });

  it("keeps the term in each card's link", async () => {
    searchParams = new URLSearchParams("periodo=2026-2");
    renderWorkspace();

    const cards = await screen.findByRole("list", { name: "Tus materias" });
    expect(
      within(cards).getByRole("link", { name: "Álgebra Lineal · Grupo 3" }),
    ).toHaveAttribute("href", "/mi-materia?periodo=2026-2&curso=11");
  });

  it("does not reopen the subject visited last", async () => {
    localStorage.setItem("sigma-fcen:mi-materia:" + USER_ID, "11");
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Mis materias" }),
    ).toBeInTheDocument();
  });

  it("opens the course a link names, with a way back to the cards", async () => {
    searchParams = new URLSearchParams("periodo=2026-2&curso=11");
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Álgebra Lineal" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mis materias" })).toHaveAttribute(
      "href",
      "/mi-materia?periodo=2026-2",
    );
    expect(screen.queryByRole("list", { name: "Tus materias" })).not.toBeInTheDocument();
    await waitFor(() => expect(listCourseMonitors).toHaveBeenCalledWith(11, expect.anything()));
  });

  it("shows the cards when the link names a course outside the term", async () => {
    searchParams = new URLSearchParams("curso=99");
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Mis materias" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tus materias" })).toBeInTheDocument();
  });
});

describe("Subject sessions table (T-08.12)", () => {
  beforeEach(() => {
    searchParams = new URLSearchParams("curso=10");
    vi.mocked(listAllTerms).mockResolvedValue([TERM_2]);
    vi.mocked(getCurrentTerm).mockResolvedValue(TERM_2);
    vi.mocked(listTeachingCourses).mockResolvedValue([CALCULO]);
    vi.mocked(listCourseMonitors).mockResolvedValue([]);
    vi.mocked(listCourseStudents).mockResolvedValue(pageOf([]));
    vi.mocked(listFrequentTopics).mockResolvedValue([]);
    sessionsMock.mockResolvedValue(pageOf([teachingSession()]));
    materialsMock.mockResolvedValue(pageOf([]));
    uploadableMock.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("shows date, monitor, students and topics of each session (CA-HU09-2)", async () => {
    renderWorkspace();

    const table = await screen.findByRole("table");
    const row = within(table).getAllByRole("row")[1]!;
    expect(row).toHaveTextContent("15 sept 2026");
    expect(row).toHaveTextContent("Sofía Díaz");
    expect(row).toHaveTextContent("Ana Pérez, Luis Gómez");
    expect(row).toHaveTextContent("Límites laterales");
  });

  it("filters by date range on the server", async () => {
    renderWorkspace();
    await screen.findByRole("table");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-09-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-09-30" } });

    await waitFor(() =>
      expect(sessionsMock).toHaveBeenLastCalledWith(
        1,
        { course: 10, dateFrom: "2026-09-01", dateTo: "2026-09-30" },
        expect.anything(),
      ),
    );
  });

  it("does not ask for an inverted range and explains why", async () => {
    renderWorkspace();
    await screen.findByRole("table");
    const calls = sessionsMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-09-01" } });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-09-10" } });

    expect(
      await screen.findByText("La fecha final no puede ser anterior a la inicial."),
    ).toBeInTheDocument();
    const last = sessionsMock.mock.calls.at(-1)!;
    expect(last[1]).toEqual({ course: 10, dateFrom: null, dateTo: "2026-09-01" });
    expect(sessionsMock.mock.calls.length).toBe(calls + 1);
  });

  it("pages through the sessions", async () => {
    sessionsMock.mockResolvedValue({
      count: 12,
      next: "http://api.test/next",
      previous: null,
      results: [teachingSession()],
    });
    renderWorkspace();
    await screen.findByRole("table");

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    await waitFor(() =>
      expect(sessionsMock).toHaveBeenLastCalledWith(
        2,
        { course: 10, dateFrom: null, dateTo: null },
        expect.anything(),
      ),
    );
    expect(await screen.findByText("Página 2 de 2")).toBeInTheDocument();
  });
});
