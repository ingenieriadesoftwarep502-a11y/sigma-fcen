import type { Metadata } from "next";

import RequireSession from "@/features/auth/session/require-session";
import PlatformSettings from "@/features/settings/components/platform-settings";

export const metadata: Metadata = { title: "Configuración · SIGMA-FCEN" };

/** Administrators only: anyone else is sent home. The API enforces the role too (RNF-SEC-004). */
export default function SettingsAdminPage() {
  return (
    <RequireSession roles={["ADMIN"]}>
      <PlatformSettings />
    </RequireSession>
  );
}
