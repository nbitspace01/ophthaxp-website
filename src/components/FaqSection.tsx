"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { FaqGrid, type FaqItem, type SupportContact } from "@/components/FaqGrid";
import { COMING_SOON, DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";


const CONTACT_PROMPT: FaqItem = {
  tag: "Support",
  q: "Still have questions?",
  popupTitle: "Register your question",
  a: "Contact our support team and we will make sure everything is clear and intuitive for you!",
  // cta: { label: "Contact Support", href: "/contact" },
  isPrompt: true,
};

/** Tabs in the first of the two rows (with "All"); the rest go on the second. */
const FIRST_ROW_TABS = 5;

/**
 * The category tabs and the question cards: the FAQ section's body, also shown
 * on its own in the phone's FAQs popup (`inSheet`), where the tabs wrap onto
 * lines instead of scrolling sideways, since the popup itself scrolls down.
 * Same tabs, same questions, same answer popups in both.
 */
export function FaqBody({
  items,
  support,
  inSheet = false,
}: {
  items: FaqItem[];
  support?: SupportContact;
  inSheet?: boolean;
}) {
  // One tab per category, in the order the categories first appear.
  const categories = Array.from(new Set(items.map((f) => f.tag || "General")));
  const tabs = ["All", ...categories];
  const TABS_ROW1 = tabs.slice(0, FIRST_ROW_TABS);
  const TABS_ROW2 = tabs.slice(FIRST_ROW_TABS);

  // Opens on the first category, as before (or "All" when there is only one).
  const [tab, setTab] = useState(categories.length > 1 ? categories[0] : "All");

  const shown = tab === "All" ? items : items.filter((f) => (f.tag || "General") === tab);

  const tabClass = (selected: boolean) =>
    cn(
      inSheet
        ? "shrink-0 whitespace-nowrap rounded-[8px] px-[clamp(8px,2.6vw,11px)] py-[clamp(5px,1.6vw,7px)] text-[clamp(11px,3.2vw,12.5px)] transition"
        : "shrink-0 whitespace-nowrap rounded-[10px] px-4 py-2.5 text-[13px] transition sm:max-w-full sm:whitespace-normal sm:px-6 sm:py-3 sm:text-center sm:text-[15px]",
      selected ? "bg-accent font-medium text-white" : "bg-ink-800 text-white/60 hover:bg-ink-700 hover:text-white",
    );

  if (inSheet) {
    return (
      <>
        <div role="tablist" aria-label="FAQ categories" className="flex flex-wrap gap-[clamp(5px,1.6vw,8px)]">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)} className={tabClass(t === tab)}>
              {t}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <FaqGrid key={tab} items={[...shown, CONTACT_PROMPT]} label="Legends of Medicine" support={support} />
        </div>
      </>
    );
  }

  return (
    <>
      {/* These labels are sentences, so wrapped they cost five rows on a phone.
          There the two design rows collapse (`contents`) into one scrolling
          row; from sm up they are the two centred rows again. */}
      <div
        role="tablist"
        aria-label="FAQ categories"
        className="no-scrollbar -mx-5 mt-8 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-col sm:items-center sm:gap-3 sm:overflow-x-visible sm:px-0 sm:pb-0"
      >
        <div className="contents sm:flex sm:flex-wrap sm:justify-center sm:gap-3">
          {TABS_ROW1.map((t) => {
            const selected = t === tab;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(t)}
                className={tabClass(selected)}
              >
                {t}
              </button>
            );
          })}
        </div>
        <div className="contents sm:flex sm:flex-wrap sm:justify-center sm:gap-3">
          {TABS_ROW2.map((t) => {
            const selected = t === tab;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(t)}
                className={tabClass(selected)}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-10 sm:mt-12">
        <FaqGrid
          key={tab}
          items={[...shown, CONTACT_PROMPT]}
          label="Legends of Medicine"
          support={support}
        />
      </div>
    </>
  );
}

export function FaqSection({
  support,
  content = DEFAULT_HOMEPAGE.faq,
}: {
  support?: SupportContact;
  /** Heading, subtitle and the questions, from the admin's Homepage tab. */
  content?: HomepageContent["faq"];
}) {
  const items = content.items;

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="mx-auto max-w-[1440px] px-5 py-10 sm:px-10 sm:py-14 lg:px-14"
    >
      <h2
        id="faq-title"
        className="text-center text-[clamp(1.75rem,3.1vw,2.6rem)] font-extrabold leading-tight tracking-[-0.015em] text-white"
      >
        {content.heading}
      </h2>

      <p className="mx-auto mt-4 max-w-[560px] text-center text-[15px] leading-relaxed text-white/50">
        {content.subtitle}
      </p>

      {items.length === 0 ? (
        <p className="mx-auto mt-8 max-w-md rounded-2xl bg-white/[0.04] px-5 py-6 text-center text-[15px] text-white/60 ring-1 ring-white/[0.06] sm:mt-12">
          {COMING_SOON}
        </p>
      ) : (
        <FaqBody items={items} support={support} />
      )}
    </section>
  );
}
