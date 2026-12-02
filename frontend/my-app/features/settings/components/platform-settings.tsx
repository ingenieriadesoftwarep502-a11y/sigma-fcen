"use client";

import { useEffect, useState } from "react";

import Alert from "@/components/ui/alert";
import Button from "@/components/ui/button";
import Icon from "@/components/ui/icon";
import PageHeader from "@/components/ui/page-header";
import { useMaterialSwitch } from "@/features/materials/material-switch";
import { requestErrorMessage } from "@/lib/api-client";
import { getMaterialSettings, setMaterialEnabled } from "@/lib/materials";

import styles from "./platform-settings.module.css";

type Loaded =
  | { status: "loading" }
  | { status: "ready"; attempt: number; enabled: boolean }
  | { status: "error"; attempt: number; message: string };

const TURNED_OFF =
  "Material de estudio deshabilitado. Estudiantes, monitores y docentes ya no pueden verlo.";
const TURNED_ON = "Material de estudio habilitado para toda la plataforma.";

/** The material switch as the API has it now, read again on `retry`. */
function useMaterialSettings() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getMaterialSettings(controller.signal).then(
      ({ enabled }) => {
        if (!controller.signal.aborted) setState({ status: "ready", attempt, enabled });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", attempt, message: requestErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const settled = state.status !== "loading" && state.attempt === attempt;
  return {
    state: settled ? state : ({ status: "loading" } as const),
    setEnabled: (enabled: boolean) => setState({ status: "ready", attempt, enabled }),
    retry: () => setAttempt((value) => value + 1),
  };
}

type CardProps = { enabled: boolean; onChange: (enabled: boolean) => void };

/** The study material switch: on for everyone, or off for everyone but administrators. */
function MaterialSwitchCard({ enabled, onChange }: CardProps) {
  const { report } = useMaterialSwitch();
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );

  async function toggle() {
    if (saving) return;
    setSaving(true);
    setResult(null);
    try {
      const saved = await setMaterialEnabled(!enabled);
      onChange(saved.enabled);
      // The rest of this session's interface follows at once.
      report(saved.enabled);
      setResult({ tone: "success", message: saved.enabled ? TURNED_ON : TURNED_OFF });
    } catch (error) {
      setResult({ tone: "error", message: requestErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="material-switch-title">
      <div className={styles.row}>
        <div>
          <h2 id="material-switch-title" className={styles.title}>
            Material de estudio
          </h2>
          <p id="material-switch-description" className={styles.description}>
            Documentos y videos que monitores y docentes publican en cada asignatura. Si lo
            deshabilitas, estudiantes, monitores y docentes dejan de verlo y de publicarlo; los
            administradores conservan el acceso y no se borra nada.
          </p>
        </div>
        <div className={styles.control}>
          <span className={styles.state} data-on={enabled || undefined} aria-hidden="true">
            {enabled ? "Activado" : "Desactivado"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-labelledby="material-switch-title"
            aria-describedby="material-switch-description"
            aria-busy={saving || undefined}
            className={styles.switch}
            onClick={toggle}
          />
        </div>
      </div>
      {result && <Alert tone={result.tone}>{result.message}</Alert>}
    </section>
  );
}

/**
 * Platform settings for administrators. For now, the global switch of the study material
 * module; the API enforces it on every material request. Container: owns each setting's
 * current state.
 */
export default function PlatformSettings() {
  const { state, setEnabled, retry } = useMaterialSettings();

  return (
    <section className={styles.page} aria-labelledby="settings-title">
      <PageHeader
        title="Configuración"
        titleId="settings-title"
        lead="Activa o desactiva módulos de la plataforma para todos los usuarios."
      />

      {state.status === "loading" && (
        <>
          <p role="status" className="sr-only">
            Cargando la configuración…
          </p>
          <div className={styles.skeleton} aria-hidden="true" />
        </>
      )}

      {state.status === "error" && (
        <div className={styles.failure}>
          <Alert tone="error">{state.message}</Alert>
          <Button variant="ghost" size="sm" onClick={retry}>
            <Icon name="refresh" />
            Intentar de nuevo
          </Button>
        </div>
      )}

      {state.status === "ready" && (
        <MaterialSwitchCard enabled={state.enabled} onChange={setEnabled} />
      )}
    </section>
  );
}
