import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MaterialSubjectPage from "@/app/(app)/material/[id]/page";
import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import { getCurrentUser } from "@/lib/auth";
import { getMaterialSettings, listMaterials, listUploadableSubjects } from "@/lib/materials";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/material/1",
  notFound: vi.fn(),
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  getMaterialSettings: vi.fn(),
  listMaterials: vi.fn(),
  listUploadableSubjects: vi.fn(),
}));

describe("MaterialSubjectPage", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "3f0c2b1e-0000-4000-8000-000000000001",
      email: "sofia.diaz@unal.edu.co",
      first_name: "Sofía",
      last_name: "Díaz",
      roles: ["MONITOR"],
    });
    vi.mocked(getMaterialSettings).mockResolvedValue({ enabled: false, updated_at: null });
    vi.mocked(listUploadableSubjects).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows a notice instead of the library while the module is disabled", async () => {
    const page = await MaterialSubjectPage({
      params: Promise.resolve({ id: "1" }),
    } as PageProps<"/material/[id]">);
    render(
      <SessionProvider>
        <MaterialSwitchProvider>{page}</MaterialSwitchProvider>
      </SessionProvider>,
    );

    expect(
      await screen.findByText("El material está deshabilitado por la administración."),
    ).toBeInTheDocument();
    expect(listUploadableSubjects).not.toHaveBeenCalled();
    expect(listMaterials).not.toHaveBeenCalled();
  });
});
