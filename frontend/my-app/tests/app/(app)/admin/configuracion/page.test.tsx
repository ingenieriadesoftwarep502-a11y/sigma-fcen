import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SettingsAdminPage from "@/app/(app)/admin/configuracion/page";
import { SessionProvider } from "@/features/auth/session/session-provider";
import { getCurrentUser, type RoleCode } from "@/lib/auth";
import { getMaterialSettings } from "@/lib/materials";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/configuracion",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  getMaterialSettings: vi.fn(),
}));

function renderPageFor(roles: RoleCode[]) {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "3f0c2b1e-0000-4000-8000-000000000001",
    email: "laura.rojas@unal.edu.co",
    first_name: "Laura",
    last_name: "Rojas",
    roles,
  });
  vi.mocked(getMaterialSettings).mockResolvedValue({ enabled: true, updated_at: null });
  render(
    <SessionProvider>
      <SettingsAdminPage />
    </SessionProvider>,
  );
}

describe("SettingsAdminPage", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends anyone without the administrator role home", async () => {
    renderPageFor(["STUDENT", "MONITOR", "TEACHER"]);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/inicio"));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("shows administrators the platform settings", async () => {
    renderPageFor(["ADMIN"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Configuración" })).toBeInTheDocument();
    expect(await screen.findByRole("switch", { name: "Material de estudio" })).toBeInTheDocument();
  });
});
