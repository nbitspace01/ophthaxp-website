"use client";

import { DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";
import Link from "next/link";
import { useState } from "react";
import { PracticeGrowthCalculator } from "@/components/PracticeGrowthCalculator";
import { ApplyFormModal } from "@/components/ApplyFormModal";

export function HomeRoiSection({
  content = DEFAULT_HOMEPAGE.roi,
}: {
  /** From the admin's Homepage tab. */
  content?: HomepageContent["roi"];
} = {}) {
  const [open, setOpen] = useState(false);

  return (
    <section
      id="roi"
      aria-labelledby="roi-title"
      /* Phones: little space under the closing buttons, so the footer follows
         straight on. From sm up as designed. */
      className="mx-auto max-w-[1440px] px-5 pb-2 pt-8 sm:px-10 sm:py-14 lg:px-14"
    >
      {/* Phones open Visualise your future from Growth tools, so the heading
          and the calculator are shown from sm up only; the closing CTA below
          stays on every screen. */}
      <div className="hidden sm:block">
      <h2
        id="roi-title"
        className="text-[clamp(1.75rem,3.1vw,2.6rem)] font-extrabold leading-tight tracking-[-0.015em] text-white"
      >
        {content.heading}
      </h2>
      <p className="mt-3 text-[15px] text-white/40">
        {content.subtitle}
      </p>

      <div className="mt-8 sm:mt-12">
        <PracticeGrowthCalculator />
      </div>
      </div>

      {/* Closing CTA. Smaller on a phone (sized to the screen width), with the
          two buttons side by side on one line; as designed from sm up. */}
      <div className="text-center sm:mt-16">
        <h3 className="text-[clamp(18px,5.6vw,22px)] font-extrabold leading-tight tracking-[-0.015em] text-white sm:text-[clamp(1.5rem,2.6vw,2.25rem)]">
          {content.closingHeading}
        </h3>
        <p className="mx-auto mt-2.5 max-w-[42rem] text-[clamp(12.5px,3.6vw,14px)] leading-relaxed text-white/45 sm:mt-4 sm:text-[15px]">
          {content.closingText}
        </p>
        <div className="mt-5 flex justify-center gap-2 sm:mt-8 sm:flex-wrap sm:gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex-1 whitespace-nowrap rounded-[10px] bg-accent px-1.5 py-3 text-[clamp(12px,3.75vw,14px)] font-semibold text-white transition hover:bg-accent-deep sm:flex-none sm:px-7 sm:py-3.5 sm:text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {content.conciergeCtaLabel}
          </button>
          <Link
            href="/programmes"
            className="flex-1 whitespace-nowrap rounded-[10px] bg-ink-800 px-1.5 py-3 text-center text-[clamp(12px,3.75vw,14px)] font-semibold text-white transition hover:bg-ink-700 sm:flex-none sm:bg-ink-850 sm:px-7 sm:py-3.5 sm:text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {content.programmesCtaLabel}
          </Link>
        </div>
      </div>

      <ApplyFormModal
        open={open}
        onClose={() => setOpen(false)}
        intent="brochure"
        courseId="homepage-roi"
      />
    </section>
  );
}
