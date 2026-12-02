import { redirect } from "next/navigation";

import { workspaceRedirectPath } from "@/features/teaching/workspace-link";

/** The follow-up now lives in the teacher's subject workspace; saved links land there. */
export default async function TeachingPage({ searchParams }: PageProps<"/seguimiento">) {
  redirect(workspaceRedirectPath(await searchParams));
}
