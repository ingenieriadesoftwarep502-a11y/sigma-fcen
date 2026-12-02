import { SUBJECT_WORKSPACE_PATH } from "@/lib/auth";

type SearchParams = Record<string, string | string[] | undefined>;

/** The workspace query values a former teacher link may carry: the term and the course. */
const KEPT = ["periodo", "curso"] as const;

/** The workspace address for a saved link to a former teacher section, keeping its term and course. */
export function workspaceRedirectPath(searchParams: SearchParams): string {
  const params = new URLSearchParams();
  for (const key of KEPT) {
    const raw = searchParams[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${SUBJECT_WORKSPACE_PATH}?${query}` : SUBJECT_WORKSPACE_PATH;
}
