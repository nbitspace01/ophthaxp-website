/**
 * Where a successful log-in goes: back to the page they came from, so someone
 * reading a programme carries on there — except the homepage, which has
 * nothing to carry on with, so that one (and no page at all) opens the account.
 *
 * Plain function, no browser APIs: the log-in form uses it, and so does the
 * Google callback route on the server.
 */
export function afterLogin(next: string | undefined, kept: string): string {
  const isHome = (path: string) => /^\/(?:[?#].*)?$/.test(path);
  for (const path of [next, kept]) {
    if (path && !isHome(path)) return path;
  }
  return "/account";
}
