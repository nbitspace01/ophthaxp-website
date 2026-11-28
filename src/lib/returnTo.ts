import { safeRedirectPath } from "@/lib/utils";

/**
 * The page someone was on when they chose to sign up, kept across the
 * verification email.
 *
 * The verify link opens in a new tab with no `next` on it, so the login that
 * follows would otherwise land on the account page. Signing up stores the page
 * here; the next successful login reads it once and clears it.
 */
const KEY = "lom.returnTo";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function rememberReturnTo(path: string | undefined): void {
  const safe = safeRedirectPath(path);
  if (!safe) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ path: safe, at: Date.now() }));
  } catch {
    /* storage blocked: they land on the account page as before */
  }
}

/** The kept page, or "" — removed either way so it is only used once. */
export function takeReturnTo(): string {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return "";
    window.localStorage.removeItem(KEY);
    const saved = JSON.parse(raw) as { path?: string; at?: number };
    if (!saved?.at || Date.now() - saved.at > MAX_AGE_MS) return "";
    return safeRedirectPath(saved.path);
  } catch {
    return "";
  }
}
