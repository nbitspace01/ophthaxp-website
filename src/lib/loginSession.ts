import type { NextResponse } from "next/server";
import type { SignInResult } from "@/lib/platformAuth";
import { platformTokenCookie, sessionCookie, type SessionUser } from "@/lib/session";

/**
 * What a successful sign-in leaves in the browser. Shared by email sign-in
 * (`/api/auth/login`) and Google sign-in (`/api/auth/google/callback`), so a
 * doctor is signed in the same way whichever button they used.
 */

export function sessionUserFrom(result: SignInResult & { user: NonNullable<SignInResult["user"]> }): SessionUser {
  return {
    id: result.user.id,
    email: result.user.email,
    firstName: result.user.first_name,
    lastName: result.user.last_name,
    role: "applicant",
    // Carried so LoMa can scope its calls to the right organization. Absent for
    // a doctor who signed up here and belongs to none, which is the ordinary
    // case and means "student".
    ...(result.orgId ? { orgId: result.orgId } : {}),
  };
}

export function setLoginCookies(res: NextResponse, sessionUser: SessionUser, jwt: string | undefined): void {
  res.cookies.set(sessionCookie.set(sessionUser));

  /*
   * Keep the platform's token as well as our own session.
   *
   * This used to be dropped on the floor, which was right while nothing needed
   * to call the backend as the doctor rather than as the website. LoMa does, so
   * it is parked in an httpOnly cookie that only the LoMa proxy reads. Sign-in
   * is the one moment it can be obtained, so not keeping it would mean asking
   * for the password again purely to get a token we were already handed.
   */
  if (jwt) {
    res.cookies.set(platformTokenCookie.set(jwt));
  } else {
    // Nothing to attach. Clear any older token rather than leaving the previous
    // doctor's behind on a shared browser.
    console.warn("[auth] platform returned no jwt — LoMa will ask for a re-login");
    res.cookies.set(platformTokenCookie.clear());
  }
}
