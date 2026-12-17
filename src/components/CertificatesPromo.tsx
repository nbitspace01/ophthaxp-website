import { DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";
import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { certificateName } from "@/components/CertificatePlate";
import { CertificateCard } from "@/components/CertificateCard";

export function CertificatesPromo({
  content = DEFAULT_HOMEPAGE.certificates,
}: {
  /** From the admin's Homepage tab. */
  content?: HomepageContent["certificates"];
} = {}) {
  const user = getSessionUser();
  const recipientName = certificateName(user?.firstName, user?.lastName);

  return (
    <section
      id="certificates"
      aria-labelledby="certificates-title"
      className="mx-auto max-w-[1600px] py-10 sm:py-14"
    >
      <div className="overflow-hidden rounded-[20px] bg-[#DED0BB] lg:grid lg:grid-cols-[42%_58%] lg:items-center lg:min-h-[440px]">
        {/* Left — text */}
        <div className="px-8 py-12 sm:px-16 sm:py-14 lg:px-24 lg:py-16">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B05A3A]">
            {content.eyebrow}
          </p>
          <h2
            id="certificates-title"
            className="mt-3 text-[clamp(2rem,4vw,3rem)] font-bold leading-tight tracking-tight text-[#1A1410]"
          >
            {content.titleLead}{" "}
            <em
              className="font-normal not-italic"
              style={{ fontFamily: "var(--font-playfair), serif", fontStyle: "italic" }}
            >
              {content.titleHighlight}
            </em>
          </h2>
          <p className="mt-4 text-[17px] leading-[1.8] text-[#4A3F35]">
            {content.text}
          </p>
          {/* Explore Programmes, and beside it — for a visitor not signed in —
              a way to see their own name on the certificate: the site's one
              log-in/sign-up form, which brings them back here. Side by side,
              wrapping onto two lines where there is no room. */}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/programmes"
              className="inline-block rounded-full bg-[#B05A3A] px-6 py-3 text-[14px] font-semibold text-white hover:opacity-90"
            >
              {content.ctaLabel}
            </Link>
            {user ? null : (
              <Link
                href={`/login?next=${encodeURIComponent("/#certificates")}`}
                className="inline-block rounded-full border border-[#B05A3A] px-6 py-3 text-[14px] font-semibold text-[#B05A3A] transition hover:bg-[#B05A3A]/10"
              >
                Login to See Your Name
              </Link>
            )}
          </div>
        </div>

        {/* Right — dark certificate card */}
        <div className="grid place-items-center px-8 pb-12 sm:px-16 sm:pb-14 lg:px-16 lg:py-16">
          <CertificateCard recipientName={recipientName} />
        </div>
      </div>
    </section>
  );
}
