import type { Metadata } from "next";
import { Suspense } from "react";

import RequireSession from "@/features/auth/session/require-session";
import MetricsPanel from "@/features/metrics/components/metrics-panel";

export const metadata: Metadata = { title: "Métricas · SIGMA-FCEN" };

/** Administrators only (CA-HU10-4): anyone else is sent home. The API enforces the role too. */
export default function MetricsAdminPage() {
  return (
    <RequireSession roles={["ADMIN"]}>
      {/* The filters are read from the URL, which is only known in the browser. */}
      <Suspense fallback={null}>
        <MetricsPanel />
      </Suspense>
    </RequireSession>
  );
}
