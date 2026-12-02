"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import HomeOverview from "@/features/auth/components/home-overview";
import SessionStatus from "@/features/auth/components/session-status";
import { useSession } from "@/features/auth/session/session-provider";
import PinnedSubjectsPanel from "@/features/catalog/components/pinned-subjects-panel";
import { HOME_PATH, hasAnyRole, homePathFor } from "@/lib/auth";

import AdminDashboard from "./admin-dashboard";
import styles from "./home-screen.module.css";

/**
 * The first screen after signing in: the user dashboard for administrators, else the account,
 * and for students the subjects they keep at hand. Teachers start on their subject's workspace,
 * so they are sent on there.
 */
export default function HomeScreen() {
  const { session } = useSession();
  const router = useRouter();
  const startPath = session.status === "authenticated" ? homePathFor(session.user.roles) : null;

  useEffect(() => {
    if (startPath && startPath !== HOME_PATH) router.replace(startPath);
  }, [startPath, router]);

  if (session.status !== "authenticated") return null;
  if (startPath !== HOME_PATH) return <SessionStatus />;

  if (hasAnyRole(session.user, ["ADMIN"])) {
    return <AdminDashboard firstName={session.user.first_name} />;
  }
  return (
    <div className={styles.home}>
      <HomeOverview />
      {hasAnyRole(session.user, ["STUDENT"]) && <PinnedSubjectsPanel userId={session.user.id} />}
    </div>
  );
}
