/**
 * Sections of the signed-in app, in sidebar order. A new section is one more entry;
 * `roles` hides it from everyone else (the API still enforces access on its own).
 */

import type { IconName } from "@/components/ui/icon";
import {
  CATALOG_ADMIN_PATH,
  HISTORY_PATH,
  HOME_PATH,
  homePathFor,
  MATERIALS_PATH,
  METRICS_ADMIN_PATH,
  MY_MONITORING_PATH,
  MY_RESERVATIONS_PATH,
  type RoleCode,
  SESSIONS_PATH,
  SETTINGS_ADMIN_PATH,
  SUBJECT_WORKSPACE_PATH,
  SUBJECTS_PATH,
  USERS_ADMIN_PATH,
} from "@/lib/auth";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** When set, only people holding at least one of these roles see the entry. */
  roles?: readonly RoleCode[];
  /** When set, the entry is hidden from people whose roles make this return true. */
  hiddenFor?: (roles: readonly RoleCode[]) => boolean;
  /** The study material module: hidden while the administration keeps it disabled. */
  material?: true;
};

export type NavOptions = {
  /** True when the material switch is off for this person (never for administrators). */
  materialDisabled?: boolean;
};

/** Home is redundant for someone who starts elsewhere, such as a teacher's workspace. */
function startsElsewhere(roles: readonly RoleCode[]): boolean {
  return homePathFor(roles) !== HOME_PATH;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: HOME_PATH, label: "Inicio", icon: "home", hiddenFor: startsElsewhere },
  { href: SUBJECT_WORKSPACE_PATH, label: "Mi materia", icon: "courses", roles: ["TEACHER"] },
  { href: SUBJECTS_PATH, label: "Asignaturas", icon: "book", roles: ["STUDENT"] },
  {
    href: MY_RESERVATIONS_PATH,
    label: "Mis reservas",
    icon: "calendar",
    roles: ["STUDENT", "MONITOR"],
  },
  { href: HISTORY_PATH, label: "Historial", icon: "clock", roles: ["STUDENT"] },
  { href: MY_MONITORING_PATH, label: "Mis monitorías", icon: "support", roles: ["MONITOR"] },
  { href: SESSIONS_PATH, label: "Sesiones", icon: "edit", roles: ["MONITOR"] },
  // Teachers reach their subject's material from the workspace.
  { href: MATERIALS_PATH, label: "Material", icon: "folder", roles: ["MONITOR"], material: true },
  { href: CATALOG_ADMIN_PATH, label: "Catálogo", icon: "catalog", roles: ["ADMIN"] },
  { href: METRICS_ADMIN_PATH, label: "Métricas", icon: "chart", roles: ["ADMIN"] },
  { href: USERS_ADMIN_PATH, label: "Usuarios", icon: "users", roles: ["ADMIN"] },
  { href: SETTINGS_ADMIN_PATH, label: "Configuración", icon: "settings", roles: ["ADMIN"] },
];

export function navItemsFor(roles: readonly RoleCode[], options: NavOptions = {}): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.some((role) => roles.includes(role))) &&
      !item.hiddenFor?.(roles) &&
      !(item.material && options.materialDisabled),
  );
}

/** A section is current on its own path and on any path below it. */
export function isCurrentSection(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
