import type { Metadata } from "next";
import { Suspense } from "react";

import RequireSession from "@/features/auth/session/require-session";
import SubjectWorkspace from "@/features/teaching/components/subject-workspace";

export const metadata: Metadata = { title: "Mi materia · SIGMA-FCEN" };

/** Teachers only: anyone else is sent home. The API enforces the role too (RN-009.1). */
export default function SubjectWorkspacePage() {
  return (
    <RequireSession roles={["TEACHER"]}>
      {/* The term and course are read from the URL, which is only known in the browser. */}
      <Suspense fallback={null}>
        <SubjectWorkspace />
      </Suspense>
    </RequireSession>
  );
}
