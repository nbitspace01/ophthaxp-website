import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { signInWithGoogle } from "@/lib/platformAuth";
import {
  GOOGLE_STATE_COOKIE,
  checkGoogleState,
  clearGoogleStateCookie,
  googleRedirectUri,
  loginPageUrl,
} from "@/lib/googleSignIn";
import { sessionUserFrom, setLoginCookies } from "@/lib/loginSession";
import { afterLogin } from "@/lib/afterLogin";

/**
 * GET /api/auth/google/callback?code&state — where Google sends the browser
 * back. Signs the person in (or creates their account) and opens the page they
 * were headed to, exactly as the email log-in does. See lib/googleSignIn.ts.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const checked = checkGoogleState(cookies().get(GOOGLE_STATE_COOKIE)?.value, params.get("state"));
  const next = checked?.next ?? "";

  const back = (error: "google" | "google_cancelled") => {
    const res = NextResponse.redirect(loginPageUrl(req, error, next), 303);
    res.cookies.set(clearGoogleStateCookie());
    return res;
  };

  // They closed Google's screen or pressed Cancel.
  if (params.get("error")) return back("google_cancelled");

  // No matching state: not a sign-in this browser started (or it expired).
  if (!checked) {
    console.warn("[auth/google] state missing or did not match");
    return back("google");
  }

  const code = params.get("code");
  if (!code) return back("google");

  const result = await signInWithGoogle({ code, redirectUri: googleRedirectUri(req) });
  if (!result.ok || !result.user) {
    console.warn("[auth/google] sign-in failed:", result.error);
    return back("google");
  }

  const sessionUser = sessionUserFrom({ ...result, user: result.user });
  const res = NextResponse.redirect(new URL(afterLogin(next || undefined, ""), req.url), 303);
  setLoginCookies(res, sessionUser, result.jwt);
  res.cookies.set(clearGoogleStateCookie());
  return res;
}
