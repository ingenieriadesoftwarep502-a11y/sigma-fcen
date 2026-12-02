import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionProvider } from "@/features/auth/session/session-provider";
import MaterialWorkspace from "@/features/materials/components/material-workspace";
import { getCurrentUser, type RoleCode } from "@/lib/auth";
import { listUploadableSubjects } from "@/lib/materials";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
}));
vi.mock("@/lib/materials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/materials")>()),
  listUploadableSubjects: vi.fn(),
}));

function renderFor(roles: RoleCode[]) {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "3f0c2b1e-0000-4000-8000-000000000001",
    email: "laura.rojas@unal.edu.co",
    first_name: "Laura",
    last_name: "Rojas",
    roles,
  });
  render(
    <SessionProvider>
      <MaterialWorkspace subjectId={1} />
    </SessionProvider>,
  );
}

describe("MaterialWorkspace back link", () => {
  beforeEach(() => {
    vi.mocked(listUploadableSubjects).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("takes a teacher back to the workspace of their subject", async () => {
    renderFor(["TEACHER"]);

    expect(await screen.findByRole("link", { name: "Mi materia" })).toHaveAttribute(
      "href",
      "/mi-materia",
    );
  });

  it("takes a monitor back to their material subjects", async () => {
    renderFor(["MONITOR", "TEACHER"]);

    expect(await screen.findByRole("link", { name: "Material" })).toHaveAttribute(
      "href",
      "/material",
    );
  });
});
