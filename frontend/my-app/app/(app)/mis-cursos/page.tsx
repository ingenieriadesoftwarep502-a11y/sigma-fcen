import { redirect } from "next/navigation";

import { workspaceRedirectPath } from "@/features/teaching/workspace-link";

/** The teacher's courses now live in their subject workspace; saved links land there. */
export default async function MyCoursesPage({ searchParams }: PageProps<"/mis-cursos">) {
  redirect(workspaceRedirectPath(await searchParams));
}
