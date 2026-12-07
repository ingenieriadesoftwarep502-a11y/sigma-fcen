import { existsSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

// The repo-root .env is the only env file, shared by backend and frontend.
// npm scripts run from frontend/my-app, so the root is two levels up.
const ROOT_ENV_FILE = path.resolve(process.cwd(), "../../.env");

const PUBLIC_PREFIX = "NEXT_PUBLIC_";

/**
 * Picks the NEXT_PUBLIC_* keys from the root .env content. Backend secrets
 * (SECRET_KEY, DATABASE_URL, ...) never reach the frontend. A variable already
 * set in the real environment (e.g. CI) wins over the file.
 */
export function publicEnvFrom(
  content: string,
  processEnv: Record<string, string | undefined>,
): Record<string, string> {
  const publicEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(parseEnv(content))) {
    if (key.startsWith(PUBLIC_PREFIX) && value !== undefined) {
      publicEnv[key] = processEnv[key] ?? value;
    }
  }
  return publicEnv;
}

/**
 * Production (ADR-014): Vercel forwards /api to the Railway backend, so the browser sees one
 * site and the HttpOnly session cookies are first-party in every browser. Django routes end in
 * a slash; the first rule keeps it, the second covers paths without one. `API_PROXY_TARGET`
 * is the backend origin, e.g. https://sigma-api.up.railway.app; unset in local development.
 */
export function apiRewrites(target: string | undefined): { source: string; destination: string }[] {
  const origin = target?.trim().replace(/\/+$/, "");
  if (!origin) return [];
  return [
    { source: "/api/:path*/", destination: `${origin}/api/:path*/` },
    { source: "/api/:path*", destination: `${origin}/api/:path*` },
  ];
}

const rootEnvContent = existsSync(ROOT_ENV_FILE) ? readFileSync(ROOT_ENV_FILE, "utf8") : "";

const nextConfig: NextConfig = {
  env: publicEnvFrom(rootEnvContent, process.env),
  // Next.js would answer /api/v1/auth/login/ with a 308 to the slash-less path, breaking POSTs.
  skipTrailingSlashRedirect: true,
  rewrites: async () => apiRewrites(process.env.API_PROXY_TARGET),
  // Dev only: lets a phone on the LAN load /_next resources (HMR, chunks),
  // whatever network this machine is on.
  allowedDevOrigins: Object.values(networkInterfaces())
    .flat()
    .filter((iface) => iface?.family === "IPv4" && !iface.internal)
    .map((iface) => iface!.address),
};

export default nextConfig;
