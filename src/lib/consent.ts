/**
 * Cookie / storage consent.
 *
 * Two groups, because that is what the site actually stores:
 *
 *  - **Necessary** — the sign-in session, the Google sign-in state, the ROI
 *    calculator's allowance cookie, a half-finished calculator draft. The site
 *    cannot work without them, so they need no consent and cannot be turned off.
 *  - **Personalisation** — the "Your Match" history of programmes and Legends
 *    viewed (`lom_activity_v1`, see lib/activity.ts). Optional: off until the
 *    visitor says yes, and wiped when they say no.
 *
 * The choice itself is kept in a first-party cookie so the server could read it
 * later if it ever needs to; it is not httpOnly because the banner reads it.
 */

export const CONSENT_COOKIE = "lom_consent";
/** Bump when the groups change, so everybody is asked again. */
const CONSENT_VERSION = 1;
/** Ask again after six months. */
const MAX_AGE_DAYS = 180;

/** Fired on window when the choice changes. */
export const CONSENT_CHANGE_EVENT = "lom:consent-change";
/** Fired on window to reopen the banner's settings (footer "Cookie settings"). */
export const CONSENT_OPEN_EVENT = "lom:consent-open";

export interface ConsentChoice {
  v: number;
  personalisation: boolean;
  /** When it was chosen, ms since the epoch. */
  at: number;
}

/** Keys of optional storage, cleared when personalisation is refused. */
const OPTIONAL_STORAGE_KEYS = ["lom_activity_v1"];

export function readConsent(): ConsentChoice | null {
  if (typeof document === "undefined") return null;
  try {
    const raw = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${CONSENT_COOKIE}=`))
      ?.slice(CONSENT_COOKIE.length + 1);
    if (!raw) return null;
    const parsed = JSON.parse(decodeURIComponent(raw)) as ConsentChoice;
    if (!parsed || parsed.v !== CONSENT_VERSION || typeof parsed.personalisation !== "boolean") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveConsent(choice: { personalisation: boolean }): ConsentChoice {
  const value: ConsentChoice = { v: CONSENT_VERSION, personalisation: choice.personalisation, at: Date.now() };
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(value))}` +
    `; Max-Age=${MAX_AGE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;

  if (!value.personalisation) {
    try {
      for (const key of OPTIONAL_STORAGE_KEYS) window.localStorage.removeItem(key);
    } catch {
      /* storage blocked: nothing to clear */
    }
  }

  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: value }));
  return value;
}

/** True only when the visitor has said yes to personalisation. */
export function hasPersonalisationConsent(): boolean {
  return readConsent()?.personalisation === true;
}

export function openConsentSettings(): void {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
