"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { AccountMenu } from "./AccountMenu";
import { HeaderTools, HEADER_TOOL_LINKS } from "./HeaderTools";

/** Centre nav — the three destinations shown in the Figma header. */
const LINKS: { label: string; href: string }[] = [
  { label: "Legends", href: "/legends" },
  { label: "Programmes", href: "/programmes" },
  // Points at the four-step walkthrough — "Every Step Towards Becoming
  // Legendary" — not at the outlook calculator. That one has its own way in,
  // the horizon chip in HeaderTools.
  { label: "Access", href: "/#how-it-works" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full bg-black">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3 max-[359px]:px-4 sm:px-10 lg:px-14"
      >
        <Link href="/" aria-label="Legends of Medicine — home" className="inline-flex shrink-0 items-center">
          <Image
            src="/brand/lom-logo-full.png"
            alt="Legends of Medicine"
            width={623}
            height={290}
            priority
            // Smaller on phones so the bar stays balanced; full size from tablet up.
            className="h-10 w-auto max-[359px]:h-9 sm:h-[62px]"
          />
        </Link>

        {/* Centre links — uppercase, wide-tracked, evenly spaced. */}
        <ul className="hidden items-center gap-12 lg:flex xl:gap-20">
          {LINKS.map((l) => (
            <li key={l.label}>
              <Link
                href={l.href}
                className="text-[15px] font-medium uppercase tracking-[0.08em] text-white/90 transition hover:text-accent-soft"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Below 360px the logo, gaps and side padding tighten so the menu
            button stays on screen; every wider screen is unchanged. */}
        <div className="flex items-center gap-3 max-[359px]:gap-2 sm:gap-5">
          <HeaderTools />
          <AccountMenu />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/90 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* The phone menu names everything the header shows only as icons, so a
          visitor can find their way without being told what each icon is. */}
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Menu"
          // pb-24 on phones: the last links can scroll clear of the bottom tab
          // bar (MobileTabBar) instead of sitting underneath it.
          className="max-h-[calc(100svh-5rem)] overflow-y-auto border-t border-white/10 px-5 pb-24 pt-2 sm:pb-5 lg:hidden"
        >
          <ul>
            {LINKS.map((l) => (
              <li key={l.label}>
                <Link
                  href={l.label === "Access" ? "/account" : l.href}
                  onClick={() => setOpen(false)}
                  className="block py-3 text-sm font-medium uppercase tracking-[0.08em] text-white/85"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-3 border-t border-white/10 pt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">
            Tools
          </p>
          <ul className="mt-1">
            {HEADER_TOOL_LINKS.map((tool) => {
              const [name, about] = tool.label.split(" — ");
              const body = (
                <>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] border border-white/10 bg-white/5 text-white/85">
                    {tool.icon({ className: "h-4 w-4" })}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">
                      {name}
                      {tool.comingSoon ? (
                        <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/55">
                          Coming soon
                        </span>
                      ) : null}
                    </span>
                    {about ? <span className="block text-xs text-white/50">{about}</span> : null}
                  </span>
                </>
              );
              return (
                <li key={tool.key}>
                  {tool.comingSoon ? (
                    <div className="flex items-center gap-3 py-2.5 opacity-60" aria-disabled>
                      {body}
                    </div>
                  ) : (
                    // A plain link: a full page load scrolls to a homepage
                    // section from any page, which the menu needs nothing more for.
                    <a
                      href={tool.href}
                      onClick={(e) => {
                        setOpen(false);
                        // On a phone the Visualise your future section is not
                        // on the homepage (it opens from Growth tools), so the
                        // link goes to the Growth tools card instead.
                        if (tool.key === "horizon" && window.matchMedia("(max-width: 639px)").matches) {
                          e.preventDefault();
                          window.location.href = "/#growth-tools";
                        }
                      }}
                      className="flex items-center gap-3 py-2.5"
                    >
                      {body}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>

          <ul className="mt-3 border-t border-white/10 pt-3">
            <li>
              <Link
                href="/account"
                onClick={() => setOpen(false)}
                className="block py-3 text-sm font-medium text-white/85"
              >
                Your account · Log in or sign up
              </Link>
            </li>
            <li>
              <Link href="/contact" onClick={() => setOpen(false)} className="block py-3 text-sm font-medium text-white/85">
                Contact us
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
