import crypto from "crypto";
import { isGoogleSignInConfigured } from "@/lib/platformAuth";
import { safeRedirectPath } from "@/lib/utils";

/**
 * "Continue with Google" — the website's half.
 *
 *   /api/auth/google/start     makes a random `state`, keeps it (and the page
 *                              to return to) in a short-lived httpOnly cookie,
 *                              and sends the browser to Google
 *   /api/auth/google/callback  checks Google sent the same `state` back, then
 *                              has the platform sign the person in, or up
 *
 * The `state` check is what stops another site from signing a visitor into an
 * account of its choosing. The Google OAuth client itself lives on the platform
 * (Super Admin > Integrations > Google Calendar); nothing Google-specific is
 * configured here.
 *
 * The button shows only when GOOGLE_SIGNIN_ENABLED=true, so it can be switched
 * on once the website's callback address is registered on that Google client.
 */

export const GOOGLE_STATE_COOKIE = "lom_google_state";
const STATE_MAX_AGE_SECONDS = 10 * 60;

export function isGoogleSignInEnabled(): boolean {
  return process.env.GOOGLE_SIGNIN_ENABLED === "true" && isGoogleSignInConfigured();
}

/** This site's callback address, from the request itself (works locally and live). */
export function googleRedirectUri(req: Request): string {
  return `${new URL(req.url).origin}/api/auth/google/callback`;
}

export function newGoogleState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** The cookie that carries `state` and the page to return to across Google. */
export function googleStateCookie(req: Request, state: string, next: string) {
  const value = Buffer.from(JSON.stringify({ s: state, n: safeRedirectPath(next) })).toString("base64url");
  return {
    name: GOOGLE_STATE_COOKIE,
    value,
    httpOnly: true,
    // "lax", not "strict": the way back is a top-level redirect from Google.
    sameSite: "lax" as const,
    secure: new URL(req.url).protocol === "https:",
    path: "/api/auth/google",
    maxAge: STATE_MAX_AGE_SECONDS,
  };
}

export function clearGoogleStateCookie() {
  return { name: GOOGLE_STATE_COOKIE, value: "", path: "/api/auth/google", maxAge: 0 };
}

/**
 * The page to return to, when the `state` Google sent back is the one this
 * browser was given; null otherwise.
 */
export function checkGoogleState(cookieValue: string | undefined, returned: string | null): { next: string } | null {
  if (!cookieValue || !returned) return null;
  try {
    const saved = JSON.parse(Buffer.from(cookieValue, "base64url").toString("utf8")) as { s?: string; n?: string };
    const a = Buffer.from(String(saved.s ?? ""));
    const b = Buffer.from(returned);
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return { next: safeRedirectPath(saved.n) };
  } catch {
    return null;
  }
}

/** Back to the log-in page with a message, keeping where they were headed. */
export function loginPageUrl(req: Request, error: "google" | "google_cancelled", next: string): URL {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", error);
  const safe = safeRedirectPath(next);
  if (safe) url.searchParams.set("next", safe);
  return url;
}
