"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ApplyFormModal } from "@/components/ApplyFormModal";
import { useApplyAutoOpen } from "@/components/useApplyAutoOpen";

export function CourseApplyButton({
  courseId,
  courseSlug,
  courseName,
  mentorName,
  label = "Apply Now",
  variant = "primary",
  block = false,
  brochureUrl,
}: {
  courseId: string;
  /**
   * The course's URL slug. When given, Apply Now navigates to `/apply/[slug]`
   * — the ten-step journey does not fit in a popup. Without it the button falls
   * back to the old modal, so call sites that have no slug keep working.
   */
  courseSlug?: string;
  courseName?: string;
  mentorName?: string;
  label?: string;
  /**
   * `primary`/`outline` are the legacy gold pills. `accent`/`accent-outline`
   * are the course-page pair from the Figma: a 12px-radius terracotta slab and
   * the dark slab beside it.
   */
  variant?: "primary" | "outline" | "accent" | "accent-outline";
  /** When true, the button stretches to fill its container (full-width CTA card). */
  block?: boolean;
  brochureUrl?: string;
}) {
  const [open, setOpen] = useState(false);

  // Someone arriving from a sign-in link lands here with ?apply=1.
  useApplyAutoOpen(useCallback(() => setOpen(true), []));

  const widthCls = block ? "w-full" : "";
  const focusCls =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950";
  const VARIANTS: Record<string, string> = {
    primary: `rounded-full bg-accent px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/30 transition hover:bg-accent-deep focus-visible:ring-accent`,
    outline: `rounded-full border border-accent/50 bg-accent/10 px-8 py-3 text-sm font-semibold text-accent transition hover:bg-accent hover:text-white focus-visible:ring-accent`,
    accent: `rounded-[12px] border-[1.5px] border-accent bg-accent h-10 px-4 text-[13.5px] font-semibold text-white whitespace-nowrap sm:h-auto transition hover:border-accent-deep hover:bg-accent-deep focus-visible:ring-accent flex items-center justify-center gap-2 sm:px-7 sm:py-3.5 sm:text-sm`,
    "accent-outline": `rounded-[12px] border-[1.5px] border-[#4A4A4A] bg-ink-800 px-7 py-3 text-sm font-medium text-[#A0A0A0] transition hover:border-white/25 hover:text-white focus-visible:ring-white/40`,
  };
  const cls = `${widthCls} ${VARIANTS[variant] ?? VARIANTS.primary} ${focusCls}`;

  const showArrow = variant === "accent";

  // The journey has its own page when we know where to send them.
  if (courseSlug) {
    return (
      <Link href={`/apply/${courseSlug}`} className={cls}>
        {label}
        {showArrow && <span aria-hidden>→</span>}
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cls}>
        {label}
        {showArrow && <span aria-hidden>→</span>}
      </button>
      <ApplyFormModal
        open={open}
        onClose={() => setOpen(false)}
        intent="apply"
        courseId={courseId}
        courseName={courseName}
        mentorName={mentorName}
        brochureUrl={brochureUrl}
      />
    </>
  );
}
