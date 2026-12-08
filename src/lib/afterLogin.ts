/**
 * Where a successful log-in goes: back to the page they came from, so someone
 * reading a programme carries on there — except the homepage, which has
 * nothing to carry on with, so that one (and no page at all) opens the account.
 *
 * A homepage link to a section ("/#roi", from Visualise your future's signup
 * wall) is NOT the bare homepage: it names the place they were working in, and
 * their answers are waiting there. Sending that to the account lost them.
 *
 * Plain function, no browser APIs: the log-in form uses it, and so does the
 * Google callback route on the server.
 */
export function afterLogin(next: string | undefined, kept: string): string {
  const isHome = (path: string) => /^\/(?:\?[^#]*)?$/.test(path);
  for (const path of [next, kept]) {
    if (path && !isHome(path)) return path;
  }
  return "/account";
}
