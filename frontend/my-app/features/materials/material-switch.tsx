"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

import { useSession } from "@/features/auth/session/session-provider";
import { hasAnyRole } from "@/lib/auth";
import { getMaterialSettings, isMaterialDisabled } from "@/lib/materials";

/**
 * What the interface knows about the global material switch. `unknown` means it could not be
 * read: the material is shown as usual and the API, which enforces the switch on every
 * request, stays the source of truth (fail-safe towards showing, never towards hiding).
 */
export type MaterialSwitchStatus = "loading" | "enabled" | "disabled" | "unknown";

type MaterialSwitchValue = {
  status: MaterialSwitchStatus;
  /** Records a new state, e.g. after an administrator changes it or the API refuses. */
  report: (enabled: boolean) => void;
};

const MaterialSwitchContext = createContext<MaterialSwitchValue | null>(null);

/** Outside the provider nothing is known, so the material is shown (the fail-safe default). */
const UNKNOWN: MaterialSwitchValue = { status: "unknown", report: () => {} };

/**
 * Reads the material switch once per signed-in session (GET /materials/settings/), so the
 * navigation, the subject pages and the teacher's workspace agree on it. It only drives the
 * interface: the API refuses material requests on its own while the module is off.
 */
export function MaterialSwitchProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const signedIn = session.status === "authenticated";
  const [status, setStatus] = useState<MaterialSwitchStatus>("loading");

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    getMaterialSettings(controller.signal).then(
      ({ enabled }) => {
        if (!controller.signal.aborted) setStatus(enabled ? "enabled" : "disabled");
      },
      () => {
        if (!controller.signal.aborted) setStatus("unknown");
      },
    );
    return () => controller.abort();
  }, [signedIn]);

  const report = useCallback((enabled: boolean) => {
    setStatus(enabled ? "enabled" : "disabled");
  }, []);

  return (
    <MaterialSwitchContext.Provider value={{ status, report }}>
      {children}
    </MaterialSwitchContext.Provider>
  );
}

export function useMaterialSwitch(): MaterialSwitchValue {
  return useContext(MaterialSwitchContext) ?? UNKNOWN;
}

/**
 * Whether the signed-in person may see the material: always for administrators; for everyone
 * else, unless the switch is known to be off. Still `loading` until the switch is read.
 */
export function useMaterialAccess(): "loading" | "allowed" | "disabled" {
  const { status } = useMaterialSwitch();
  const { session } = useSession();
  if (session.status === "authenticated" && hasAnyRole(session.user, ["ADMIN"])) {
    return "allowed";
  }
  if (status === "loading") return "loading";
  return status === "disabled" ? "disabled" : "allowed";
}

/**
 * Turns a failed material request into the switch's state when the API says the module was
 * disabled meanwhile. Returns whether it was that refusal.
 */
export function useReportMaterialDisabled(): (error: unknown) => boolean {
  const { report } = useMaterialSwitch();
  return useCallback(
    (error: unknown) => {
      if (!isMaterialDisabled(error)) return false;
      report(false);
      return true;
    },
    [report],
  );
}
