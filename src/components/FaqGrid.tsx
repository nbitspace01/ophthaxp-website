"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mail, MessageCircle, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type FaqItem = {
  q: string;
  /** Heading shown inside the popup, when it should differ from the card. */
  popupTitle?: string;
  a: string;
  cta?: { label: string; href: string };
  tag?: string;
  isPrompt?: boolean;
};

/** Read from the LEGAL_SUPPORT_* env keys on the server and passed down, so
 *  the popup never carries its own copy of the address or number. */
export type SupportContact = { email: string; phone: string; hours?: string };

const SUPPORT_LINK =
  "flex items-center gap-2.5 rounded-[10px] border border-white/10 bg-ink-800 px-3.5 py-2.5 text-[14px] font-medium text-white transition hover:border-white/25 hover:bg-ink-700";

/** The body of the "Still have questions?" popup: two ways to reach us. */
function SupportPanel({ contact }: { contact: SupportContact }) {
  // wa.me wants digits only, country code included.
  const whatsappHref = `https://wa.me/${contact.phone.replace(/\D/g, "")}`;
  // Opens a blank Gmail compose window addressed to support, so the customer
  // writes and sends the question themselves.
  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    contact.email,
  )}&su=${encodeURIComponent("Question about Legends of Medicine")}`;

  return (
    <div className="mt-4">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={SUPPORT_LINK}>
          <MessageCircle aria-hidden className="h-4 w-4 text-accent-soft" />
          WhatsApp
        </a>
        <a href={gmailHref} target="_blank" rel="noopener noreferrer" className={SUPPORT_LINK}>
          <Mail aria-hidden className="h-4 w-4 text-accent-soft" />
          Email us
        </a>
      </div>
      {contact.hours ? (
        <p className="mt-2 text-[12px] text-white/45">Support hours: {contact.hours}</p>
      ) : null}
    </div>
  );
}

export function FaqGrid({
  items,
  label,
  support,
}: {
  items: FaqItem[];
  label: string;
  support?: SupportContact;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);

  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(() => {
      setOpenIndex(null);
      setClosing(false);
    }, 300);
  }, []);

  const toggle = useCallback(
    (index: number) => {
      if (openIndex === index) {
        close();
      } else {
        setClosing(false);
        setOpenIndex(index);
      }
    },
    [openIndex, close],
  );

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, close]);

  useEffect(() => {
    if (openIndex === null) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popupRef.current?.contains(target)) return;
      for (const btn of cardRefs.current) {
        if (btn?.contains(target)) return;
      }
      close();
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [openIndex, close]);

  useEffect(() => {
    if (openIndex !== null && !closing) {
      popupRef.current?.focus({ preventScroll: true });
    }
  }, [openIndex, closing]);

  // Lock body scroll when popup is open
  useEffect(() => {
    if (openIndex !== null) {
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = ""; };
    }
  }, [openIndex]);

  if (items.length === 0) return null;

  const card = openIndex !== null ? items[openIndex] : null;

  // Get the origin card rect for the zoom animation
  const originCard = openIndex !== null ? cardRefs.current[openIndex] : null;
  const originRect = originCard?.getBoundingClientRect();

  return (
    <div className="scroll-mt-28">
      <div className="grid gap-[clamp(8px,2.6vw,12px)] sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {items.map((item, i) => (
          <div key={item.q} className="flex">
            <button
              type="button"
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              aria-expanded={i === openIndex}
              onClick={() => toggle(i)}
              className={cn(
                /* No min-height on a phone: in one column it only pads six
                   cards out to a screen and a half each way. The question
                   itself sets the height there; the grid keeps the even rows
                   from sm up. */
                "group flex w-full flex-col justify-start gap-1.5 rounded-[16px] border px-[clamp(12px,3.8vw,16px)] py-3.5 text-left active:scale-[0.99] sm:rounded-[18px] sm:active:scale-100 transition-colors duration-300 ease-out motion-reduce:transition-none sm:min-h-[128px] sm:gap-4 sm:p-6",
                item.isPrompt
                  ? "border-accent/40 bg-accent/10 hover:bg-accent/20"
                  : i === openIndex
                    ? "border-accent/50 bg-ink-700 ring-1 ring-accent/20"
                    : "border-white/10 bg-ink-800 hover:border-white/25 hover:bg-ink-700",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              )}
            >
              {item.tag ? (
                <span className="text-[clamp(9.5px,2.7vw,11px)] font-medium uppercase tracking-[0.12em] text-white/35 sm:text-[11px]">
                  {item.tag}
                </span>
              ) : (
                <span aria-hidden className="hidden h-[13px] sm:block" />
              )}

              <span className="flex w-full items-center justify-between gap-3 sm:items-start sm:gap-4">
                {/* Phones: the question's number, in the accent, before it. */}
                <span
                  aria-hidden
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-[11px] font-bold tabular-nums text-accent-soft ring-1 ring-accent/20 sm:hidden"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                {/* Smaller and lighter on a phone; as designed from sm up. */}
                <span className="min-w-0 flex-1 text-[clamp(13px,3.7vw,14.5px)] font-medium leading-[1.5] text-white/90 sm:text-base sm:font-semibold sm:leading-[26px] sm:text-white">
                  {item.q}
                </span>

                <span
                  aria-hidden
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition sm:mt-0.5 sm:h-7 sm:w-7",
                    i === openIndex
                      ? "border-accent/50 bg-accent/10 text-white"
                      : "border-white/15 text-white/60 group-hover:border-white/35 group-hover:text-white",
                  )}
                >
                  {i === openIndex ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                </span>
              </span>
            </button>
          </div>
        ))}
      </div>

      {/* Fullscreen backdrop + zoom popup */}
      {openIndex !== null && card && (
        <div
          ref={backdropRef}
          className={cn(
            "fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-5",
            closing ? "faq-backdrop-out" : "faq-backdrop-in",
          )}
          onClick={(e) => {
            if (e.target === backdropRef.current) close();
          }}
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <div
            ref={popupRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={card.popupTitle ?? card.q}
            className={cn(
              "relative w-full max-w-lg overflow-hidden rounded-[18px] border border-accent/30 bg-gradient-to-b from-[#221C1A] via-[#171514] to-[#121111] shadow-2xl ring-1 ring-accent/15 focus:outline-none",
              closing ? "faq-popup-out" : "faq-popup-in",
            )}
            style={
              originRect
                ? ({
                    "--faq-ox": `${originRect.left + originRect.width / 2}px`,
                    "--faq-oy": `${originRect.top + originRect.height / 2}px`,
                  } as React.CSSProperties)
                : undefined
            }
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -top-[100px] left-1/2 h-[200px] w-[320px] -translate-x-1/2 rounded-full bg-accent/25 blur-[90px]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
            />

            <div className="relative max-h-[82svh] overflow-y-auto p-[clamp(14px,4.4vw,20px)] sm:max-h-[70vh] sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <span className="truncate rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-soft ring-1 ring-accent/25">
                  {card.tag ?? "Question"}
                </span>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close answer"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-accent/50 bg-accent/10 text-white transition hover:border-accent hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                </button>
              </div>

              <h3 className="mt-3 text-[clamp(14.5px,4.2vw,16.5px)] font-semibold leading-[1.45] text-white sm:mt-3.5 sm:text-[19px] sm:font-bold sm:leading-[28px]">
                {card.popupTitle ?? card.q}
              </h3>

              {/* Left-aligned on a phone: justified text in a narrow box opens wide
                  gaps between words. */}
              <p className="mt-2 text-left text-[clamp(13px,3.6vw,14px)] leading-[1.65] text-white/70 sm:mt-2.5 sm:text-justify sm:text-[15px] sm:leading-[26px] sm:text-white/75">
                {card.a}
              </p>

              {card.isPrompt && support && <SupportPanel contact={support} />}

              {card.cta && (
                <Link
                  href={card.cta.href}
                  className="mt-4 inline-flex w-fit items-center rounded-[10px] bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-deep"
                >
                  {card.cta.label}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="sr-only">
        <h3>{label} — all questions and answers</h3>
        <dl>
          {items.map((entry) => (
            <div key={entry.q}>
              <dt>{entry.q}</dt>
              <dd>{entry.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
