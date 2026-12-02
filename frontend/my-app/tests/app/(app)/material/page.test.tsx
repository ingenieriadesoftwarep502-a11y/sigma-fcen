import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MaterialPage from "@/app/(app)/material/page";
import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialSettings, listUploadableSubjects } from "@/lib/materials";

import { UPLOADABLE } from "../../../features/materials/fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/material",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  getMaterialSettings: vi.fn(),
  listUploadableSubjects: vi.fn(),
}));

function renderPage(enabled: boolean) {
  vi.mocked(getMaterialSettings).mockResolvedValue({ enabled, updated_at: null });
  render(
    <SessionProvider>
      <MaterialSwitchProvider>
        <MaterialPage />
      </MaterialSwitchProvider>
    </SessionProvider>,
  );
}

describe("MaterialPage", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "3f0c2b1e-0000-4000-8000-000000000001",
      email: "sofia.diaz@unal.edu.co",
      first_name: "Sofía",
      last_name: "Díaz",
      roles: ["MONITOR"],
    });
    vi.mocked(listUploadableSubjects).mockResolvedValue([UPLOADABLE]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("lists the monitor's subjects while the module is enabled", async () => {
    renderPage(true);

    expect(
      await screen.findByRole("list", { name: "Asignaturas donde puedes subir material" }),
    ).toBeInTheDocument();
  });

  it("shows a notice instead of the subjects while the module is disabled", async () => {
    renderPage(false);

    expect(
      await screen.findByText("El material está deshabilitado por la administración."),
    ).toBeInTheDocument();
    expect(listUploadableSubjects).not.toHaveBeenCalled();
  });
});
