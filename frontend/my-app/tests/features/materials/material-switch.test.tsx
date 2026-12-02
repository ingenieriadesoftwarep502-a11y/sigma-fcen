import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/features/auth/session/session-provider";
import MaterialGate from "@/features/materials/components/material-gate";
import MaterialLibrary from "@/features/materials/components/material-library";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import { ApiError } from "@/lib/api-client";
import { getCurrentUser, type RoleCode } from "@/lib/auth";
import { getMaterialSettings, listMaterials, MATERIAL_DISABLED_MESSAGE } from "@/lib/materials";

import { pageOf } from "../availability/fixtures";
import { SUBJECT } from "./fixtures";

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
  listMaterials: vi.fn(),
}));

const settingsMock = vi.mocked(getMaterialSettings);
const NOTICE = "El material está deshabilitado por la administración.";

function signIn(roles: RoleCode[]) {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "3f0c2b1e-0000-4000-8000-000000000001",
    email: "ana.perez@unal.edu.co",
    first_name: "Ana",
    last_name: "Pérez",
    roles,
  });
}

function renderGate(roles: RoleCode[], content = <p>Biblioteca</p>) {
  signIn(roles);
  render(
    <SessionProvider>
      <MaterialSwitchProvider>
        <MaterialGate>{content}</MaterialGate>
      </MaterialSwitchProvider>
    </SessionProvider>,
  );
}

describe("material switch", () => {
  beforeEach(() => {
    settingsMock.mockResolvedValue({ enabled: true, updated_at: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows the material while the module is enabled, asking only once", async () => {
    renderGate(["STUDENT"]);

    expect(await screen.findByText("Biblioteca")).toBeInTheDocument();
    await waitFor(() => expect(settingsMock).toHaveBeenCalledTimes(1));
  });

  it("replaces the material with a notice for anyone but administrators", async () => {
    settingsMock.mockResolvedValue({ enabled: false, updated_at: null });
    renderGate(["STUDENT", "MONITOR", "TEACHER"]);

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.queryByText("Biblioteca")).not.toBeInTheDocument();
  });

  it("keeps the material for administrators while disabled", async () => {
    settingsMock.mockResolvedValue({ enabled: false, updated_at: null });
    renderGate(["ADMIN"]);

    await waitFor(() => expect(settingsMock).toHaveBeenCalled());
    expect(await screen.findByText("Biblioteca")).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it("shows the material when the switch cannot be read: the server still decides", async () => {
    settingsMock.mockRejectedValue(new ApiError(0, "Network error", null));
    renderGate(["STUDENT"]);

    await waitFor(() => expect(settingsMock).toHaveBeenCalled());
    expect(await screen.findByText("Biblioteca")).toBeInTheDocument();
  });

  it("switches to the notice when the server says the module was disabled meanwhile", async () => {
    vi.mocked(listMaterials).mockImplementation((_subject, kind) =>
      kind === "DOCUMENT"
        ? Promise.reject(
            new ApiError(403, MATERIAL_DISABLED_MESSAGE, {
              type: "material_disabled",
              detail: MATERIAL_DISABLED_MESSAGE,
            }),
          )
        : Promise.resolve(pageOf([])),
    );
    renderGate(
      ["STUDENT"],
      <MaterialLibrary subject={SUBJECT} canUpload={false} audience="student" />,
    );

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Material de apoyo" })).not.toBeInTheDocument();
  });
});
