/**
 * What a doctor does on the site, kept in their browser, for "Your Match".
 *
 * Like a shop that suggests from what you have looked at and bought: viewing a
 * programme, opening a Legend's profile, tapping a specialty filter, playing a
 * programme film and running Visualise your future are each recorded here, and
 * Your Match scores the programmes from them (lib/activityMatch.ts).
 *
 * Recorded only when the visitor has accepted "Personalisation" in the cookie
 * banner (lib/consent.ts); refusing clears what was kept.
 *
 * Kept on this device only (localStorage) for now: nothing leaves the browser,
 * and a doctor on a second device starts with the outlook saved on their
 * account. The shape is small and plain so it can move to the account later.
 */

export type ActivityKind = "programme" | "legend" | "filter" | "video" | "outlook";

export interface ActivityEvent {
  k: ActivityKind;
  /** The programme's or Legend's slug, where there is one. */
  slug?: string;
  /** What to call it in the reason ("Building Modern Glaucoma Practice"). */
  name?: string;
  /** Specialty words it stands for ("glaucoma", "cornea"…). */
  words?: string[];
  /** When, in ms since the epoch. */
  at: number;
}

import { hasPersonalisationConsent } from "./consent";

const KEY = "lom_activity_v1";
/** Enough history to know someone, small enough to stay quick. */
const MAX = 150;
/** The same thing done again within this window is one visit, not two. */
const DEDUPE_MS = 10 * 60 * 1000;

export function readActivity(): ActivityEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as ActivityEvent[]) : [];
    return Array.isArray(list) ? list.filter((e) => e && typeof e.k === "string" && typeof e.at === "number") : [];
  } catch {
    return [];
  }
}

/** Record one thing the doctor did. Never throws: tracking must not break a page. */
export function trackActivity(event: Omit<ActivityEvent, "at">): void {
  if (typeof window === "undefined") return;
  // Optional storage: only with the visitor's yes from the cookie banner.
  if (!hasPersonalisationConsent()) return;
  try {
    const now = Date.now();
    const list = readActivity();
    const last = list[list.length - 1];
    const same =
      last &&
      last.k === event.k &&
      (last.slug ?? "") === (event.slug ?? "") &&
      (last.words ?? []).join() === (event.words ?? []).join() &&
      now - last.at < DEDUPE_MS;
    if (same) return;
    list.push({ ...event, at: now });
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* storage full or blocked: Your Match simply falls back */
  }
}
