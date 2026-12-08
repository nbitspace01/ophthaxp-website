"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, LogIn, UserPlus } from "lucide-react";

/**
 * The wall that comes down over the ROI results once a visitor has used their
 * free allowance.
 *
 * It sits over the panel rather than replacing it, so what they have already
 * seen stays visible behind the blur. Somebody who has read two real answers
 * and is being asked for the third understands the trade; somebody staring at
 * an empty box does not.
 *
 * The server decides when this appears — everything here is presentation.
 */

export interface RoiQuota {
  pincodesUsed: number;
  controlChangesUsed: number;
  freePincodes: number;
  freeControlChanges: number;
}

export function RoiSignupGate({
  reason,
  quota,
}: {
  reason: "pincodes" | "controlChanges" | null;
  quota: RoiQuota | null;
}) {
  const pathname = usePathname() || "/";
  // Come back to the calculator, not the top of the page, once they are in.
  const next = encodeURIComponent(`${pathname}#roi`);

  const isControls = reason === "controlChanges";

  const heading = isControls
    ? "Keep Shaping Your Future"
    : "Keep Shaping Your Future";

  /**
   * Only name a number when this visitor really reached it.
   *
   * The wall can also come down because the shared-network backstop ran out —
   * several people on one hospital connection between them — and in that case
   * this visitor has used fewer than the limit. Telling them they explored two
   * locations when they explored one is the kind of small lie that makes
   * somebody distrust the numbers above it, so the copy stays general.
   */
  const reachedOwnLimit = isControls
    ? quota !== null && quota.controlChangesUsed >= quota.freeControlChanges
    : quota !== null && quota.pincodesUsed >= quota.freePincodes;

  /** What they have used. Stated plainly, without reproach. */
  const used = isControls
    ? quota && reachedOwnLimit
      ? "You have used your two free outlooks."
      : "You have used your two free outlooks."
    : quota && reachedOwnLimit
      ? "You have used your two free outlooks."
      : "You have used your two free outlooks.";

  /**
   * What an account opens up, in the panel's own terms. Deliberately does NOT
   * begin "create a free account" — the button directly below already says
   * that, and hearing it twice in three lines reads as a pitch.
   */
  const offer = isControls
    ? "Create a free account or log in to generate more."
    : "Create a free account or log in to generate more.";

  return (
    /* Phones: the card at the top of the outlook (map first), where the panel
       opens — centred in a column that tall, it landed below the fold. */
    <div className="absolute inset-0 z-[1200] flex items-start justify-center p-5 pt-10 sm:items-center sm:pt-5">
      {/* The blur is what makes this read as "there is more here" rather than
          "this failed to load". pointer-events on the backdrop stop anyone
          clicking the controls underneath it. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-ink-800/70 backdrop-blur-md"
      />

      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="roi-gate-heading"
        className="relative w-full max-w-sm rounded-2xl bg-[#0f0f12] p-[clamp(16px,5vw,24px)] text-center ring-1 ring-white/10 sm:p-6"
      >
        <span className="mx-auto inline-flex h-10 w-10 items-center sm:h-11 sm:w-11 justify-center rounded-full bg-accent/15">
          <Lock className="h-5 w-5 text-accent" aria-hidden />
        </span>

        <h3
          id="roi-gate-heading"
          className="mt-3 text-[clamp(15px,4.6vw,17px)] font-semibold leading-snug text-white sm:mt-3.5 sm:text-[17px]"
        >
          {heading}
        </h3>

        <p className="mt-2 text-[clamp(12px,3.7vw,13px)] leading-relaxed text-white/55 sm:text-[13px]">
          {used}{" "}
          <span className="text-white/75">{offer}</span>
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:mt-5 sm:gap-2.5">
          <Link
            href={`/signup?next=${next}`}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent whitespace-nowrap px-3 text-[clamp(12.5px,3.9vw,14px)] font-semibold text-white transition sm:px-5 sm:text-[14px] hover:bg-accent-deep"
          >
            <UserPlus className="h-4 w-4" aria-hidden />
            Create a Free Account
          </Link>

          <Link
            href={`/login?next=${next}`}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl whitespace-nowrap px-3 text-[clamp(12.5px,3.9vw,14px)] font-medium text-white/70 sm:px-5 sm:text-[14px] ring-1 ring-white/15 transition hover:bg-white/5 hover:text-white"
          >
            <LogIn className="h-4 w-4" aria-hidden />
            I Already Have an Account
          </Link>
        </div>

        <p className="mt-3 text-[11px] text-white/35 sm:mt-4">
          Free. No card needed.
        </p>
      </div>
    </div>
  );
}
