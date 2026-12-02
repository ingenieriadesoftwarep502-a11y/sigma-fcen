/** How the teacher's workspace names its figures, in Spanish. */

/** e.g. "1 sesión", "9 sesiones". */
export function sessionCountLabel(count: number): string {
  return `${count} ${count === 1 ? "sesión" : "sesiones"}`;
}
