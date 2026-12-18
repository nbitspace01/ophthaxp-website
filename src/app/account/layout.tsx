import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Reads a cookie and live data, so nothing under here can be prerendered. */
export const dynamic = "force-dynamic";

/** The signed-in shell; the session check lives in DashboardShell. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell loginNext="/account">{children}</DashboardShell>;
}
