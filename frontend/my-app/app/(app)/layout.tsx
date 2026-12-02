import type { ReactNode } from "react";

import AppShell from "@/components/layouts/app-shell/app-shell";
import AccountMenu from "@/features/auth/components/account-menu";
import RequireSession from "@/features/auth/session/require-session";
import { SessionProvider } from "@/features/auth/session/session-provider";
import { MaterialSwitchProvider } from "@/features/materials/material-switch";
import AppNavigation from "@/features/navigation/components/app-navigation";

/** Every route in this group needs a signed-in user; the API enforces it too. */
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      {/* The study material switch, read once per session for every section. */}
      <MaterialSwitchProvider>
        <AppShell navigation={<AppNavigation />} account={<AccountMenu />}>
          <RequireSession>{children}</RequireSession>
        </AppShell>
      </MaterialSwitchProvider>
    </SessionProvider>
  );
}
