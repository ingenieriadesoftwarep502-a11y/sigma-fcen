import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import MetricsAdminPage from "@/app/(app)/admin/metricas/page";
import { SessionProvider } from "@/features/auth/session/session-provider";
import { getCurrentUser, type RoleCode } from "@/lib/auth";
import { listAllTerms, listSubjects } from "@/lib/catalog";
import { getMetricsDashboard, listMonitorCompliance } from "@/lib/metrics";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/metricas",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getCurrentUser: vi.fn(),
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
}));

function renderPageFor(roles: RoleCode[]) {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "3f0c2b1e-0000-4000-8000-000000000001",
    email: "ada.admin@unal.edu.co",
    first_name: "Ada",
    last_name: "Admin",
    roles,
  });
  vi.mocked(listAllTerms).mockResolvedValue([]);
  vi.mocked(listSubjects).mockResolvedValue({ count: 0, next: null, previous: null, results: [] });
  vi.mocked(getMetricsDashboard).mockReturnValue(new Promise(() => undefined));
  vi.mocked(listMonitorCompliance).mockResolvedValue([]);
  render(
    <SessionProvider>
      <MetricsAdminPage />
    </SessionProvider>,
  );
}

describe("MetricsAdminPage (CA-HU10-4)", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends anyone without the administrator role home", async () => {
    renderPageFor(["STUDENT", "MONITOR", "TEACHER"]);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/inicio"));
    expect(getMetricsDashboard).not.toHaveBeenCalled();
  });

  it("shows administrators the metrics panel", async () => {
    renderPageFor(["ADMIN"]);

    expect(await screen.findByRole("heading", { level: 1, name: "Métricas" })).toBeInTheDocument();
  });
});
