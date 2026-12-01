"use client";

import { useState } from "react";
import { logOutAndStay } from "@/lib/logout";

/**
 * Sign out.
 *
 * Nothing is thrown away — the application stays exactly as it was, which is
 * the whole promise of the flow. Only the cookie goes.
 */
export function LogoutButton() {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    // Stays on a public page, goes home from a private one (lib/logout.ts).
    await logOutAndStay();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="rounded-md border border-white/15 px-4 py-2 text-sm font-medium text-white/70 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? "Signing out…" : "Log out"}
    </button>
  );
}
