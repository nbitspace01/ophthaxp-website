"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Layers, UserRound } from "lucide-react";

/**
 * The phone's bottom bar: Legends, Programmes, Access.
 *
 * Phones only (hidden from `sm` up, where the header carries these links), so
 * the site moves like an app in the hand: the three places a visitor goes are
 * always one thumb away, whatever they have scrolled to.
 *
 * Access goes to Your Space. Somebody signed out is sent from there to log in
 * and brought straight back, so the one link serves both.
 *
 * Shown on the browsing pages (home, Legends, Programmes). A programme page has
 * its own bar at the bottom (Apply), so it is not used there.
 */
const TABS = [
  { href: "/legends", label: "Legends", icon: BookOpen, match: (p: string) => p.startsWith("/legends") },
  { href: "/programmes", label: "Programmes", icon: Layers, match: (p: string) => p.startsWith("/programmes") },
  { href: "/account", label: "Access", icon: UserRound, match: (p: string) => p.startsWith("/account") },
];

export function MobileTabBar() {
  const pathname = usePathname() || "/";

  return (
    <>
      {/* Keeps the last of the page clear of the bar. */}
      <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] sm:hidden" />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="grid h-16 grid-cols-3">
          {TABS.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                    active ? "text-accent-soft" : "text-white/70 hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
