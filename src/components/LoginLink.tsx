"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/**
 * A "Log in" link that brings the reader back to the page they were on.
 *
 * Someone halfway down an apply page who decides to log in first expects to
 * come back to that page, not to land in their account. So the link carries
 * the current address as `next`; the login page checks it is one of ours
 * (`safeRedirectPath`) and goes there once signed in.
 *
 * The path is known on the first render; the query string (e.g. `?step=2`) is
 * added after mount, so the link works without a Suspense boundary.
 */
export function LoginLink({
  className,
  children,
  ariaLabel,
}: {
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [here, setHere] = useState(pathname);

  useEffect(() => {
    setHere(`${window.location.pathname}${window.location.search}`);
  }, [pathname]);

  // Every page brings them back to itself, the home page included (someone in
  // the calculator there expects to return to it). Only the login or sign-up
  // page itself has no way back, since that would be a loop.
  const hrefFor = (at: string) =>
    /^\/(login|signup)(\/|$|\?|#)/.test(at) ? "/login" : `/login?next=${encodeURIComponent(at)}`;
  const href = hrefFor(here);

  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={className}
      onClick={(e) => {
        // The #section can change without a navigation (e.g. /#roi), so read
        // the address as it is at the moment of the click.
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const now = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (now === here) return;
        e.preventDefault();
        router.push(hrefFor(now));
      }}
    >
      {children}
    </Link>
  );
}
