import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import AppNavigation from "@/features/navigation/components/app-navigation";
import { getCurrentUser, type RoleCode } from "@/lib/auth";
import { getMaterialSettings } from "@/lib/materials";

let pathname = "/inicio";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => pathname,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  getMaterialSettings: vi.fn(),
}));

const getCurrentUserMock = vi.mocked(getCurrentUser);
const settingsMock = vi.mocked(getMaterialSettings);

async function renderFor(roles: RoleCode[], materialEnabled = true) {
  settingsMock.mockResolvedValue({ enabled: materialEnabled, updated_at: null });
  getCurrentUserMock.mockResolvedValue({
    id: "3f0c2b1e-0000-4000-8000-000000000001",
    email: "ana.perez@unal.edu.co",
    first_name: "Ana",
    last_name: "Pérez",
    roles,
  });
  render(
    <SessionProvider>
      <MaterialSwitchProvider>
        <AppNavigation />
      </MaterialSwitchProvider>
    </SessionProvider>,
  );
  await screen.findAllByRole("link");
}

describe("AppNavigation", () => {
  afterEach(() => {
    pathname = "/inicio";
    vi.clearAllMocks();
  });

  it("links everyone to the home screen", async () => {
    await renderFor(["STUDENT"]);

    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/inicio");
  });

  it("links administrators to user administration", async () => {
    await renderFor(["TEACHER", "ADMIN"]);

    expect(screen.getByRole("link", { name: "Usuarios" })).toHaveAttribute(
      "href",
      "/admin/usuarios",
    );
  });

  it("links administrators to the metrics panel (FASE-09)", async () => {
    await renderFor(["ADMIN"]);

    expect(screen.getByRole("link", { name: "Métricas" })).toHaveAttribute(
      "href",
      "/admin/metricas",
    );
  });

  it("offers no metrics link to anyone else", async () => {
    await renderFor(["STUDENT", "MONITOR", "TEACHER"]);

    expect(screen.queryByRole("link", { name: "Métricas" })).not.toBeInTheDocument();
  });

  it("offers no such link to anyone else", async () => {
    await renderFor(["STUDENT", "MONITOR", "TEACHER"]);

    expect(screen.queryByRole("link", { name: "Usuarios" })).not.toBeInTheDocument();
  });

  it("links a student who is also a monitor to the explorer and their monitoring", async () => {
    await renderFor(["STUDENT", "MONITOR"]);

    expect(screen.getByRole("link", { name: "Asignaturas" })).toHaveAttribute(
      "href",
      "/asignaturas",
    );
    expect(screen.getByRole("link", { name: "Mis monitorías" })).toHaveAttribute(
      "href",
      "/mis-monitorias",
    );
    expect(screen.queryByRole("link", { name: "Mis cursos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Catálogo" })).not.toBeInTheDocument();
  });

  it("links monitors only to their own monitoring, never to the whole catalog", async () => {
    await renderFor(["MONITOR"]);

    expect(screen.getByRole("link", { name: "Mis monitorías" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Asignaturas" })).not.toBeInTheDocument();
  });

  it("links students to the explorer but not to monitoring", async () => {
    await renderFor(["STUDENT"]);

    expect(screen.getByRole("link", { name: "Asignaturas" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Mis monitorías" })).not.toBeInTheDocument();
  });

  it("folds the slot search into the subjects and availability into monitoring", async () => {
    await renderFor(["STUDENT", "MONITOR"]);

    expect(screen.queryByRole("link", { name: "Buscar monitorías" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Mi disponibilidad" })).not.toBeInTheDocument();
  });

  it("links students and monitors to their reservations (FASE-04)", async () => {
    await renderFor(["STUDENT"]);
    expect(screen.getByRole("link", { name: "Mis reservas" })).toHaveAttribute(
      "href",
      "/mis-reservas",
    );
  });

  it("offers no reservations link to teachers or administrators", async () => {
    await renderFor(["TEACHER", "ADMIN"]);

    expect(screen.queryByRole("link", { name: "Mis reservas" })).not.toBeInTheDocument();
  });

  it("links monitors to their sessions and students to their history (FASE-05)", async () => {
    await renderFor(["MONITOR"]);
    expect(screen.getByRole("link", { name: "Sesiones" })).toHaveAttribute("href", "/sesiones");
    expect(screen.queryByRole("link", { name: "Historial" })).not.toBeInTheDocument();
  });

  it("links students to their history only", async () => {
    await renderFor(["STUDENT"]);
    expect(screen.getByRole("link", { name: "Historial" })).toHaveAttribute("href", "/historial");
    expect(screen.queryByRole("link", { name: "Sesiones" })).not.toBeInTheDocument();
  });

  it("links monitors to the material they publish (FASE-07)", async () => {
    await renderFor(["MONITOR"]);
    expect(screen.getByRole("link", { name: "Material" })).toHaveAttribute("href", "/material");
  });

  it("offers no material link to students, who find it inside each subject", async () => {
    await renderFor(["STUDENT"]);

    expect(screen.queryByRole("link", { name: "Material" })).not.toBeInTheDocument();
  });

  it("gives a teacher a single entry: the workspace of their subject", async () => {
    await renderFor(["TEACHER"]);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName("Mi materia");
    expect(links[0]).toHaveAttribute("href", "/mi-materia");
  });

  it("folds courses, follow-up and material into the teacher's workspace", async () => {
    await renderFor(["TEACHER"]);

    expect(screen.queryByRole("link", { name: "Inicio" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Mis cursos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Seguimiento" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Material" })).not.toBeInTheDocument();
  });

  it("keeps the monitor's material entry for a teacher who also monitors", async () => {
    await renderFor(["TEACHER", "MONITOR"]);

    expect(screen.getByRole("link", { name: "Mi materia" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Material" })).toHaveAttribute("href", "/material");
    expect(screen.getByRole("link", { name: "Mis monitorías" })).toBeInTheDocument();
  });

  it("keeps the dashboard home for an administrator who also teaches", async () => {
    await renderFor(["TEACHER", "ADMIN"]);

    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/inicio");
    expect(screen.getByRole("link", { name: "Mi materia" })).toHaveAttribute("href", "/mi-materia");
  });

  it("offers no workspace link to students, monitors or administrators", async () => {
    await renderFor(["STUDENT", "MONITOR", "ADMIN"]);

    expect(screen.queryByRole("link", { name: "Mi materia" })).not.toBeInTheDocument();
  });

  it("marks the workspace as current on its page", async () => {
    pathname = "/mi-materia";
    await renderFor(["TEACHER"]);

    expect(screen.getByRole("link", { name: "Mi materia" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("hides the monitor's material entry while the module is disabled", async () => {
    await renderFor(["MONITOR"], false);

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Material" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("link", { name: "Mis monitorías" })).toBeInTheDocument();
  });

  it("keeps the material entry for an administrator who also monitors", async () => {
    await renderFor(["MONITOR", "ADMIN"], false);

    await waitFor(() => expect(settingsMock).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Material" })).toHaveAttribute("href", "/material");
  });

  it("links administrators to the platform settings", async () => {
    await renderFor(["ADMIN"]);

    expect(screen.getByRole("link", { name: "Configuración" })).toHaveAttribute(
      "href",
      "/admin/configuracion",
    );
  });

  it("offers the platform settings to administrators only", async () => {
    await renderFor(["STUDENT", "MONITOR", "TEACHER"]);

    expect(screen.queryByRole("link", { name: "Configuración" })).not.toBeInTheDocument();
  });

  it("links administrators to the catalog", async () => {
    await renderFor(["ADMIN"]);

    expect(screen.getByRole("link", { name: "Catálogo" })).toHaveAttribute(
      "href",
      "/admin/catalogo",
    );
  });

  it("marks the section in view as the current page", async () => {
    pathname = "/admin/usuarios";
    await renderFor(["ADMIN"]);

    expect(screen.getByRole("link", { name: "Usuarios" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
  });
});
