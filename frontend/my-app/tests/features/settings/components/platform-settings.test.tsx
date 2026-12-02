import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import PlatformSettings from "@/features/settings/components/platform-settings";
import { ApiError } from "@/lib/api-client";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialSettings, setMaterialEnabled } from "@/lib/materials";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/admin/configuracion",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  getMaterialSettings: vi.fn(),
  setMaterialEnabled: vi.fn(),
}));

const settingsMock = vi.mocked(getMaterialSettings);
const updateMock = vi.mocked(setMaterialEnabled);

function renderSettings() {
  render(
    <SessionProvider>
      <MaterialSwitchProvider>
        <PlatformSettings />
      </MaterialSwitchProvider>
    </SessionProvider>,
  );
}

describe("PlatformSettings", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "3f0c2b1e-0000-4000-8000-000000000001",
      email: "admin@unal.edu.co",
      first_name: "Admin",
      last_name: "FCEN",
      roles: ["ADMIN"],
    });
    settingsMock.mockResolvedValue({ enabled: true, updated_at: "2026-11-30T15:00:00Z" });
    updateMock.mockResolvedValue({ enabled: false, updated_at: "2026-12-01T15:00:00Z" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows whether study material is on", async () => {
    renderSettings();

    const toggle = await screen.findByRole("switch", { name: "Material de estudio" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Activado")).toBeInTheDocument();
  });

  it("turns study material off and confirms it", async () => {
    renderSettings();

    fireEvent.click(await screen.findByRole("switch", { name: "Material de estudio" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Material de estudio deshabilitado. Estudiantes, monitores y docentes ya no pueden verlo.",
    );
    expect(updateMock).toHaveBeenCalledWith(false);
    expect(screen.getByRole("switch", { name: "Material de estudio" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByText("Desactivado")).toBeInTheDocument();
  });

  it("turns study material back on", async () => {
    settingsMock.mockResolvedValue({ enabled: false, updated_at: null });
    updateMock.mockResolvedValue({ enabled: true, updated_at: "2026-12-01T15:00:00Z" });
    renderSettings();

    const toggle = await screen.findByRole("switch", { name: "Material de estudio" });
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    fireEvent.click(toggle);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Material de estudio habilitado para toda la plataforma.",
    );
    expect(updateMock).toHaveBeenCalledWith(true);
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  it("keeps the previous state and says why when the change fails", async () => {
    updateMock.mockRejectedValue(
      new ApiError(403, "Forbidden", { detail: "No tienes permiso para realizar esta acción." }),
    );
    renderSettings();

    fireEvent.click(await screen.findByRole("switch", { name: "Material de estudio" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No tienes permiso para realizar esta acción.",
    );
    expect(screen.getByRole("switch", { name: "Material de estudio" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("offers a retry when the state cannot be read", async () => {
    settingsMock.mockRejectedValueOnce(new ApiError(500, "Server Error", null));
    renderSettings();

    fireEvent.click(await screen.findByRole("button", { name: "Intentar de nuevo" }));

    expect(await screen.findByRole("switch", { name: "Material de estudio" })).toBeInTheDocument();
  });
});
