"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  CONSENT_OPEN_EVENT,
  readConsent,
  saveConsent,
} from "@/lib/consent";

/**
 * The cookie banner, on every page (mounted once in the root layout).
 *
 * Shown until the visitor chooses, and again from the footer's "Cookie
 * settings". Accept and Reject sit side by side at the same size: refusing has
 * to be as easy as agreeing, or the consent does not count.
 *
 * Phones: a sheet across the bottom, over the tab bar / Apply bar, so the
 * choice is made before those are used. From `sm` up: a card in the
 * bottom-left corner that leaves the page readable behind it.
 */
export function CookieConsent() {
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [personalisation, setPersonalisation] = useState(false);
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  // Nothing renders on the server: the choice lives in the browser, and
  // rendering the banner first would flash it at people who already chose.
  useEffect(() => {
    const current = readConsent();
    if (!current) setOpen(true);

    const reopen = () => {
      const c = readConsent();
      setPersonalisation(c?.personalisation ?? false);
      setManaging(true);
      setOpen(true);
      requestAnimationFrame(() => boxRef.current?.focus());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  if (!open) return null;

  const choose = (value: boolean) => {
    saveConsent({ personalisation: value });
    setOpen(false);
    setManaging(false);
  };

  const btn =
    "inline-flex h-11 w-full items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-[13.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 sm:h-10 sm:text-[13px]";
  const primary = `${btn} bg-accent text-white hover:bg-accent-deep`;
  const secondary = `${btn} border border-white/25 bg-white/[0.04] text-white hover:border-white/45 hover:bg-white/[0.08]`;

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="animate-fadeUp fixed inset-x-0 bottom-0 z-[70] rounded-t-[18px] border-t border-white/10 bg-ink-950/[0.97] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 text-white shadow-[0_-12px_40px_rgba(0,0,0,0.6)] backdrop-blur-md outline-none sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[340px] sm:rounded-[16px] sm:border sm:p-4 2xl:w-[380px] 2xl:p-5 sm:shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
    >
      <h2 id={titleId} className="text-[15px] font-semibold sm:text-base">
        {managing ? "Cookie settings" : "Your privacy"}
      </h2>

      {managing ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex items-start justify-between gap-4 rounded-[12px] border border-white/10 bg-white/[0.03] p-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">Necessary</p>
              <p className="mt-0.5 text-[12px] leading-[1.5] text-white/60">
                Keeps you signed in, secures forms and saves your progress.
              </p>
            </div>
            <span className="shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-white/45">
              Always on
            </span>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-[12px] border border-white/10 bg-white/[0.03] p-3">
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold">Personalisation</span>
              <span className="mt-0.5 block text-[12px] leading-[1.5] text-white/60">
                Remembers the programmes and Legends you view, on this device only, to suggest your best match.
              </span>
            </span>
            <span className="relative mt-0.5 inline-flex shrink-0">
              <input
                type="checkbox"
                role="switch"
                checked={personalisation}
                onChange={(e) => setPersonalisation(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="h-6 w-11 rounded-full bg-white/20 transition peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-ink-950"
              />
              <span
                aria-hidden
                className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition peer-checked:translate-x-5"
              />
            </span>
          </label>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" className={secondary} onClick={() => choose(false)}>
              Reject optional
            </button>
            <button type="button" className={primary} onClick={() => choose(personalisation)}>
              Save choices
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-[12.5px] leading-[1.55] text-white/70 2xl:text-[13px]">
            We use necessary cookies to run this site. With your permission we also remember what you view to
            personalise programme suggestions. No ads or third-party tracking.{" "}
            <Link href="/privacy#cookies" className="text-white underline underline-offset-2 hover:text-accent-soft">
              Privacy Policy
            </Link>
          </p>
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button type="button" className={secondary} onClick={() => choose(false)}>
              Reject optional
            </button>
            <button type="button" className={primary} onClick={() => choose(true)}>
              Accept all
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setPersonalisation(readConsent()?.personalisation ?? false);
              setManaging(true);
            }}
            className="mt-2.5 w-full text-center text-[12.5px] font-medium text-white/60 underline-offset-2 transition hover:text-white hover:underline"
          >
            Manage preferences
          </button>
        </>
      )}
    </div>
  );
}
