import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import TeachingPage from "@/app/(app)/seguimiento/page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

function visit(searchParams: Record<string, string | string[] | undefined>) {
  return TeachingPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) });
}

describe("TeachingPage (folded into the subject workspace)", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends the old follow-up address to the workspace", async () => {
    await visit({});

    expect(redirect).toHaveBeenCalledWith("/mi-materia");
  });

  it("keeps the term and course that a saved link named", async () => {
    await visit({ periodo: "2026-1", curso: "11" });

    expect(redirect).toHaveBeenCalledWith("/mi-materia?periodo=2026-1&curso=11");
  });

  it("drops anything else from the query", async () => {
    await visit({ curso: ["11", "12"], otro: "x" });

    expect(redirect).toHaveBeenCalledWith("/mi-materia?curso=11");
  });
});
