/**
 * The white band directly under the hero, in the place "Making of a Legend"
 * held on phones.
 *
 * PLACEHOLDER: structure and styles only, until the final HTML and assets
 * arrive. A true full-width band — white edge to edge, with no side margins,
 * border, rounding or shadow — and only its content is held to the page's
 * 1440px column, with the page's usual responsive padding.
 */
export function LegacyBandSection() {
  return (
    <section
      id="legacy"
      aria-labelledby="legacy-title"
      className="w-full scroll-mt-20 bg-white"
    >
      <div className="mx-auto max-w-[1440px] px-5 py-[clamp(2.5rem,10vw,3.5rem)] sm:px-10 sm:py-20 lg:px-14">
        {/* Placeholder content — replaced by the final HTML. */}
        <h2
          id="legacy-title"
          className="text-center text-[clamp(1.2rem,6vw,1.75rem)] font-extrabold leading-tight tracking-[-0.015em] text-black sm:text-[clamp(1.75rem,3.1vw,2.6rem)]"
        >
          Section heading
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-[13px] leading-relaxed text-black/55 sm:mt-4 sm:text-[17px]">
          Placeholder text for the new section. The final copy and assets will go here.
        </p>
      </div>
    </section>
  );
}
