import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import MyCoursesPage from "@/app/(app)/mis-cursos/page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

function visit(searchParams: Record<string, string | string[] | undefined>) {
  return MyCoursesPage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve(searchParams),
  });
}

describe("MyCoursesPage (folded into the subject workspace)", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends the old courses address to the workspace", async () => {
    await visit({});

    expect(redirect).toHaveBeenCalledWith("/mi-materia");
  });

  it("keeps the term a saved link named", async () => {
    await visit({ periodo: "2026-1" });

    expect(redirect).toHaveBeenCalledWith("/mi-materia?periodo=2026-1");
  });
});
