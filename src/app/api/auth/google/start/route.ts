import { NextResponse } from "next/server";
import { googleSignInUrl } from "@/lib/platformAuth";
import {
  googleRedirectUri,
  googleStateCookie,
  isGoogleSignInEnabled,
  loginPageUrl,
  newGoogleState,
} from "@/lib/googleSignIn";
import { clientKey, rateLimit } from "@/lib/rateLimit";
import { safeRedirectPath } from "@/lib/utils";

/**
 * GET /api/auth/google/start?next=/path — "Continue with Google".
 * Sends the browser to Google's account picker. See lib/googleSignIn.ts.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const next = safeRedirectPath(new URL(req.url).searchParams.get("next"));

  if (!isGoogleSignInEnabled()) {
    return NextResponse.redirect(loginPageUrl(req, "google", next), 303);
  }

  const limit = rateLimit(`google-start:ip:${clientKey(req)}`, 30, 15 * 60_000);
  if (!limit.ok) {
    return NextResponse.redirect(loginPageUrl(req, "google", next), 303);
  }

  const state = newGoogleState();
  const url = await googleSignInUrl({ redirectUri: googleRedirectUri(req), state });
  if (!url) {
    return NextResponse.redirect(loginPageUrl(req, "google", next), 303);
  }

  const res = NextResponse.redirect(url, 303);
  res.cookies.set(googleStateCookie(req, state, next));
  return res;
}
