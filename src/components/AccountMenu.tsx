"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { User } from "lucide-react";
import { LoginLink } from "./LoginLink";
import { logOutAndStay } from "@/lib/logout";

/**
 * The person icon in the header.
 *
 * Signed out it is simply the login link — a menu holding a single item is just
 * a click in the way. Signed in it opens the account menu.
 *
 * The link to the student LMS used to live here and has been taken out for now.
 */

interface Account {
  user: { email: string; firstName: string } | null;
  application: { id?: number; return_path?: string; current_step?: number } | null;
}

export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // One request, and it costs nothing when logged out: the route answers from
  // the cookie and only reaches the platform if there is a session.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/applications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled && body) setAccount(body as Account);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signedIn = Boolean(account?.user);

  // Resolved on the server at click time (app/account/continue/route.ts): the
  // course is looked up live, so a renamed or removed one lands on the account
  // page instead of a 404.
  const resumeHref = account?.application?.id
    ? `/account/continue?id=${account.application.id}`
    : "/account/continue";

  // Stays on a public page, goes home from a private one (lib/logout.ts).
  const handleLogout = () => logOutAndStay();

  const iconCls =
    "inline-flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition hover:text-accent-soft";

  // Nobody signed in — the icon is the login link itself.
  if (!signedIn) {
    return (
      <>
      {/* Phones: the words, not an icon — the one thing a first-time visitor
          needs to find in the header. Same link, same return to this page. */}
      <LoginLink
        ariaLabel="Log in or create an account"
        className="inline-flex h-9 items-center rounded-full px-3 text-[14px] font-medium text-white/90 ring-1 ring-white/15 transition hover:text-accent-soft sm:hidden"
      >
        Log in
      </LoginLink>
      {/* Brings the reader back to this page after logging in. */}
      <LoginLink ariaLabel="Log in or create an account" className={`group/tip relative hidden sm:inline-flex ${iconCls.replace("inline-flex ", "")}`}>
        <User className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden />
        {/* Hover label, styled like the header tool chips' labels. Right-aligned
            because the icon is the last thing in the header. */}
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 top-full z-50 mt-2 hidden whitespace-nowrap rounded-full border border-white/10 bg-black/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60 shadow-lg backdrop-blur group-hover/tip:block group-focus-visible/tip:block"
        >
          Sign up
        </span>
      </LoginLink>
      </>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Your account"
        className={`relative ${iconCls}`}
      >
        <User className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden />
        <span
          aria-hidden
          className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-black"
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-10 z-50 w-[13rem] overflow-hidden rounded-xl bg-ink-850 py-1 ring-1 ring-white/15 shadow-xl shadow-black/50 sm:top-11 sm:w-60 sm:py-1.5"
        >
          <p className="truncate px-3.5 py-1.5 text-[11px] text-white/45 sm:px-4 sm:py-2 sm:text-xs">
            {account?.user?.email}
          </p>

          <Link
            href="/account"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-3.5 py-2 text-[13px] text-white/85 transition hover:bg-white/5 hover:text-white sm:px-4 sm:py-2.5 sm:text-sm"
          >
            Your space
          </Link>

          {account?.application ? (
            <Link
              href={resumeHref}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3.5 py-2 text-[13px] text-white/85 transition hover:bg-white/5 hover:text-white sm:px-4 sm:py-2.5 sm:text-sm"
            >
              Continue where you left off
            </Link>
          ) : null}

          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="block w-full px-3.5 py-2 text-left text-[13px] text-white/60 transition hover:bg-white/5 hover:text-white sm:px-4 sm:py-2.5 sm:text-sm"
          >
            Log out
          </button>
        </div>
      ) : null}

    </div>
  );
}
