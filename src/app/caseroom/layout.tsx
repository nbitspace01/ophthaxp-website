import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Reads a cookie and live data, so nothing under here can be prerendered. */
export const dynamic = "force-dynamic";

/**
 * Caseroom sits at `/caseroom`, outside `/account`, but in the same signed-in
 * shell. Logged out, it sends them to the login form and back here after.
 */
export default function CaseroomLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell loginNext="/caseroom">{children}</DashboardShell>;
}
