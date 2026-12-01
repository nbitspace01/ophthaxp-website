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
      className="mx-auto max-w-[1440px] px-5 py-10 sm:px-10 sm:py-14 lg:px-14"
    >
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

      {/* Closing CTA */}
      <div className="mt-10 text-center sm:mt-16">
        <h3 className="text-[clamp(1.5rem,2.6vw,2.25rem)] font-extrabold leading-tight tracking-[-0.015em] text-white">
          {content.closingHeading}
        </h3>
        <p className="mx-auto mt-4 max-w-[42rem] text-[15px] leading-relaxed text-white/45">
          {content.closingText}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-[10px] bg-accent px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {content.conciergeCtaLabel}
          </button>
          <Link
            href="/programmes"
            className="rounded-[10px] bg-ink-850 px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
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
