import { describe, expect, it } from "vitest";

import nextConfig, { apiRewrites } from "@/next.config";

describe("API proxy on Vercel (FASE-10, ADR-014)", () => {
  it("forwards /api to the backend keeping Django's trailing slash", () => {
    expect(apiRewrites("https://api.up.railway.app/")).toEqual([
      { source: "/api/:path*/", destination: "https://api.up.railway.app/api/:path*/" },
      { source: "/api/:path*", destination: "https://api.up.railway.app/api/:path*" },
    ]);
  });

  it("adds no rewrite when no backend is configured (local development)", () => {
    expect(apiRewrites(undefined)).toEqual([]);
    expect(apiRewrites("  ")).toEqual([]);
  });

  it("never strips the trailing slash before proxying", () => {
    // Otherwise /api/v1/auth/login/ would answer 308 and every POST would break.
    expect(nextConfig.skipTrailingSlashRedirect).toBe(true);
  });
});
