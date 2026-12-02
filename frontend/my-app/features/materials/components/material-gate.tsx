"use client";

import type { ReactNode } from "react";

import EmptyState from "@/components/ui/empty-state";
import { MATERIAL_DISABLED_MESSAGE } from "@/lib/materials";

import { useMaterialAccess } from "../material-switch";
import styles from "./material-gate.module.css";

/** Says the material is off for now. Presentational. */
export function MaterialDisabledNotice() {
  return (
    <div className={styles.notice}>
      <EmptyState title={MATERIAL_DISABLED_MESSAGE}>
        <p>Cuando la administración lo habilite de nuevo, volverás a verlo aquí.</p>
      </EmptyState>
    </div>
  );
}

/**
 * Shows the material only while the person may see it: a notice replaces it when an
 * administrator turned the module off. Nothing renders while the switch is being read, so no
 * material request starts just to be refused.
 */
export default function MaterialGate({ children }: { children: ReactNode }) {
  const access = useMaterialAccess();
  if (access === "loading") {
    return (
      <p role="status" className="sr-only">
        Cargando el material…
      </p>
    );
  }
  return access === "disabled" ? <MaterialDisabledNotice /> : children;
}
