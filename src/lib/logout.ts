/**
 * Log out, and stay on this page when it is public.
 *
 * Login already returns people to the page they started from; logout used to
 * send everyone to the homepage. Now a programme or Legend page stays put and
 * simply redraws logged out (header, CTAs). Only a page that needs a login —
 * Your Space and the rest of /account — sends them home.
 *
 * No list of private pages is kept here. The layout that enforces the login
 * (app/account/layout.tsx) also marks its page with REQUIRES_LOGIN_ATTR, so
 * whatever it protects — today's tabs and any added later — is recognised
 * from the page itself.
 *
 * Browser only.
 */
export const REQUIRES_LOGIN_ATTR = "data-requires-login";

export async function logOutAndStay(): Promise<void> {
  const isPrivate = Boolean(document.querySelector(`[${REQUIRES_LOGIN_ATTR}]`));
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);

  // A full load either way: every server component has to render without the
  // cookie. reload(), not href = same URL, which would not reload with a #hash.
  if (isPrivate) window.location.href = "/";
  else window.location.reload();
}
