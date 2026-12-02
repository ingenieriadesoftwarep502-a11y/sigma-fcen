import type { Metadata } from "next";

import RequireSession from "@/features/auth/session/require-session";
import MaterialGate from "@/features/materials/components/material-gate";
import MaterialSubjects from "@/features/materials/components/material-subjects";

export const metadata: Metadata = { title: "Material · SIGMA-FCEN" };

/**
 * Monitors and teachers pick the subject they add material to (FASE-07). While the
 * administration keeps the module disabled, a notice takes its place.
 */
export default function MaterialPage() {
  return (
    <RequireSession roles={["MONITOR", "TEACHER"]}>
      <MaterialGate>
        <MaterialSubjects />
      </MaterialGate>
    </RequireSession>
  );
}
