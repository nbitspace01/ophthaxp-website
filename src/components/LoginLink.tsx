"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  const [here, setHere] = useState(pathname);

  useEffect(() => {
    setHere(`${window.location.pathname}${window.location.search}`);
  }, [pathname]);

  // No way back from: the home page (logging in from there means "take me to
  // my account", which is where the login page goes by default), and the login
  // or sign-up page itself (that would be a loop).
  const skip = here === "/" || /^\/(\?|#)/.test(here) || /^\/(login|signup)(\/|$|\?)/.test(here);
  const href = skip ? "/login" : `/login?next=${encodeURIComponent(here)}`;

  return (
    <Link href={href} aria-label={ariaLabel} className={className}>
      {children}
    </Link>
  );
}
