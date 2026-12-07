import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { LEGAL, isPlaceholder } from "@/lib/legal";

/**
 * Shared shell for the four policy pages (/privacy, /terms, /refunds, /contact).
 *
 * These pages are read by two very different audiences: a doctor deciding
 * whether to hand over a phone number, and a payment-gateway reviewer checking
 * a list. Both want plain prose in a narrow column, so the shell keeps the
 * measure short and the type large rather than reusing the marketing layout.
 */

export function LegalPage({
  title,
  intro,
  children,
  showLastUpdated = false,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  /**
   * The "Last updated" line under the title. Off on every page by default, at
   * the client's request. The date itself stays in LEGAL.lastUpdated
   * (LEGAL_LAST_UPDATED), so a page can turn it back on with this prop.
   */
  showLastUpdated?: boolean;
}) {
  warnAboutPlaceholders();

  return (
    <>
      <Navbar />
      <main className="bg-ink-950">
        <div className="mx-auto w-full max-w-[760px] px-5 pb-20 pt-10 sm:px-8 sm:pb-24 sm:pt-24">
          <p className="text-xs uppercase tracking-[0.28em] text-white/40">
            {LEGAL.brandName}
          </p>
          <h1 className="mt-3 font-sans text-[30px] font-extrabold leading-tight tracking-[-0.02em] text-white sm:mt-4 sm:font-serif sm:text-5xl sm:font-normal sm:tracking-normal">
            {title}
          </h1>
          {showLastUpdated ? (
            <p className="mt-4 text-sm text-white/40">
              Last updated: {LEGAL.lastUpdated}
            </p>
          ) : null}

          {intro ? (
            <div className="mt-6 border-l-2 border-accent/60 pl-4 text-justify text-[15px] leading-relaxed text-white/70 [hyphens:none] [text-justify:inter-word] sm:mt-8 sm:pl-5 sm:text-lg">
              {intro}
            </div>
          ) : null}

          <div className="mt-9 sm:mt-12">{children}</div>
        </div>
      </main>
      <Footer />
    </>
  );
}

/** A titled block. Anchored so support can link a doctor straight to one clause. */
export function Section({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 border-t border-white/10 py-7 first:border-t-0 sm:py-8 first:pt-0"
    >
      <h2 className="font-sans text-[20px] font-bold leading-snug tracking-[-0.015em] text-white sm:font-serif sm:text-2xl sm:font-normal sm:tracking-normal">{heading}</h2>
      <div className="mt-3 space-y-3.5 text-justify text-[14.5px] leading-relaxed text-white/70 [hyphens:none] [text-justify:inter-word] sm:mt-4 sm:space-y-4 sm:text-[15px]">
        {children}
      </div>
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function Bullets({ children }: { children: ReactNode }) {
  return (
    <ul className="ml-1 list-outside list-disc space-y-2 pl-4 marker:text-accent/70">
      {children}
    </ul>
  );
}

/** Term-and-definition rows, for the "what we collect and why" tables. */
export function DefRow({
  term,
  children,
}: {
  term: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1 border-b border-white/5 py-3 last:border-b-0 sm:grid-cols-[200px_1fr] sm:gap-6">
      <dt className="text-sm font-medium text-white/90">{term}</dt>
      <dd className="text-[15px] leading-relaxed text-white/65">{children}</dd>
    </div>
  );
}

export function DefList({ children }: { children: ReactNode }) {
  return <dl className="mt-2">{children}</dl>;
}

/** The registered entity block, repeated at the foot of each policy. */
export function EntityBlock() {
  return (
    <address className="not-italic text-[15px] leading-relaxed text-white/65">
      <span className="text-white/90">{LEGAL.entityName}</span>
      <br />
      trading as {LEGAL.brandName}
      <br />
      {LEGAL.registeredAddress.map((line) => (
        <span key={line}>
          {line}
          <br />
        </span>
      ))}
      <br />
      Email:{" "}
      <a
        className="text-accent-soft underline [overflow-wrap:anywhere]"
        href={`mailto:${LEGAL.supportEmail}`}
      >
        {LEGAL.supportEmail}
      </a>
      <br />
      Phone: {LEGAL.supportPhone} ({LEGAL.supportHours})
    </address>
  );
}

/**
 * The grievance officer's contact block, shared by /privacy and /contact.
 *
 * Until a named officer is configured (LEGAL_GRIEVANCE_NAME), the name falls
 * back to the designation itself — printing it twice ("Grievance Officer /
 * Grievance Officer, …") looked broken, so the name line only shows when it
 * says something the designation line does not.
 */
export function GrievanceOfficerBlock() {
  const { name, designation, email } = LEGAL.grievanceOfficer;
  const hasOwnName = name.trim().toLowerCase() !== designation.trim().toLowerCase();

  return (
    <address className="not-italic leading-relaxed text-white/65">
      {hasOwnName ? (
        <>
          <span className="text-white/90">{name}</span>
          <br />
        </>
      ) : null}
      {designation}, {LEGAL.entityName}
      <br />
      <a className="text-accent-soft underline [overflow-wrap:anywhere]" href={`mailto:${email}`}>
        {email}
      </a>
    </address>
  );
}

/**
 * Development-only reminder that lib/legal.ts still holds placeholders.
 *
 * This used to render a banner on the page itself, which put scaffolding in
 * front of anyone previewing the site. It logs to the dev server terminal
 * instead: still hard to miss while working, invisible to anyone looking at the
 * page. Returns early in production, so it costs a build nothing.
 */
function warnAboutPlaceholders() {
  if (process.env.NODE_ENV === "production") return;

  const unfilled = [
    ["entityName", LEGAL.entityName],
    ["registeredAddress", LEGAL.registeredAddress.join(", ")],
    ["privacyEmail", LEGAL.privacyEmail],
    ["supportPhone", LEGAL.supportPhone],
    ["grievanceOfficer.name", LEGAL.grievanceOfficer.name],
    ["grievanceOfficer.email", LEGAL.grievanceOfficer.email],
  ].filter(([, value]) => isPlaceholder(value));

  if (unfilled.length === 0) return;

  console.warn(
    `[legal] ${unfilled.length} placeholder${unfilled.length === 1 ? "" : "s"} still unfilled in src/lib/legal.ts — ` +
      `${unfilled.map(([key]) => key).join(", ")}. ` +
      "Razorpay rejects policies containing placeholder text.",
  );
}
