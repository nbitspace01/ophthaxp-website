import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { JourneySection } from "@/components/JourneySection";
import { LegendsVideo } from "@/components/LegendsVideo";
import { ProgramsSection } from "@/components/ProgramsSection";
import { HowItWorks } from "@/components/HowItWorks";
import { HomeRoiSection } from "@/components/HomeRoiSection";
import { CertificatesPromo } from "@/components/CertificatesPromo";
import { SmartAssist } from "@/components/SmartAssist";
import { FaqSection } from "@/components/FaqSection";
import { LEGAL } from "@/lib/legal";
import { Footer } from "@/components/Footer";
import { MobileGrowthTools } from "@/components/MobileGrowthTools";
import { MobileTabBar } from "@/components/MobileTabBar";
import { getSessionUser } from "@/lib/session";
import { certificateName } from "@/components/CertificatePlate";
import { fetchHomepageContent } from "@/lib/homepage";
import { COMING_SOON } from "@/lib/homepageContent";
import { courseListJsonLd, jsonLdHtml } from "@/lib/seo";
import {
  fetchCoursesFromBackend,
  fetchDoctorsFromBackend,
  fetchFeaturedProgrammeFromBackend,
  fetchHeroImagesFromBackend,
  publicDoctor,
  publicProgram,
  selectDisplayDoctors,
} from "@/lib/courses";

export const dynamic = "force-dynamic";

/**
 * Phones (below md): each homepage section takes one full screen, like the
 * hero — the space between the navbar (4rem) and the bottom tab bar (4rem,
 * shown below sm only) — with its content centred in it. From md up the
 * sections are as they always were.
 */
const MOBILE_SCREEN =
  "flex min-w-0 min-h-[calc(100svh-8rem-env(safe-area-inset-bottom))] flex-col justify-center [&>*]:w-full [&>*]:min-w-0 sm:min-h-[calc(100svh-4rem)] md:block md:min-h-0";

export default async function HomePage() {
  const [programs, doctors, heroImages, featuredProgramme, content] = await Promise.all([
    fetchCoursesFromBackend(),
    fetchDoctorsFromBackend(),
    fetchHeroImagesFromBackend(),
    fetchFeaturedProgrammeFromBackend(),
    // The text, from the admin's Homepage tab (fallback text where it is empty).
    fetchHomepageContent(),
  ]);

  // The name on the phone's Certificate popup, as on the Recognition section.
  const sessionUser = getSessionUser();
  const recipientName = certificateName(sessionUser?.firstName, sessionUser?.lastName);

  const courseLd = courseListJsonLd(
    programs.map((p) => ({ name: p.name, slug: p.slug, description: p.description })),
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(courseLd) }}
      />
      <Navbar />
      {/* One order for every screen: the hero, the new white band, the
          programmes, the growth tools, the film, the certificate, the FAQs.
          Making of a Legend and Your Path into LoM show from `md` up only.
          Phones open the Certificate
          and the FAQs from Growth tools, so those show from `sm` up. On a
          phone the ROI section shows only its closing call to action, so it
          is moved to the end there (`order-last`) to keep closing the page;
          `order` does nothing outside the phone's flex column. */}
      <main className="flex flex-col sm:block">
        {/* The hero's row of quick links ("Making of a Legend ›", "Your Path
            into LoM ›") is switched off: no `quickLinks` passed, so it is not
            shown. Hero and HeroQuickLinks still accept them. */}
        <Hero images={heroImages} content={content.hero} />
        {/* The new white band (LegacyBandSection) goes here, directly under the
            hero. Not rendered until its final HTML and assets arrive, so no
            placeholder text reaches the page: add <LegacyBandSection /> here. */}
        <div className="hidden md:block">
          <JourneySection content={content.journey} />
        </div>
        {/* `min-w-0`: in the phone's flex column the programme rail would
            otherwise stretch this past the screen and scroll the page sideways. */}
        <div className={`min-w-0 ${MOBILE_SCREEN}`}>
          <ProgramsSection
            doctors={selectDisplayDoctors(doctors).map(publicDoctor)}
            programs={programs.map(publicProgram)}
            content={content.programmes}
          />
        </div>
        {/* Growth tools, phones only: the three tool cards (Visualise your future,
            Caseroom, LoMa). From `sm` up, Visualise your future's own section. */}
        <div className={`${MOBILE_SCREEN} sm:!hidden`}>
          <MobileGrowthTools
            certificateLabel="Certificate"
            faqLabel="FAQs"
            certificate={{ content: content.certificates, recipientName, signedIn: Boolean(sessionUser) }}
            faq={{
              content: content.faq,
              support: { email: LEGAL.supportEmail, phone: LEGAL.supportPhone, hours: LEGAL.supportHours },
            }}
          />
        </div>
        <div className="order-last sm:order-none">
          <HomeRoiSection content={content.roi} />
        </div>
        <div className="hidden md:block">
          <HowItWorks
            eyebrow={content.path.eyebrow}
            heading={content.path.heading}
            steps={content.path.steps}
            emptyText={COMING_SOON}
          />
        </div>
        <div className={MOBILE_SCREEN}>
          <LegendsVideo featured={featuredProgramme} heading={content.film.heading} />
        </div>
        <div className="hidden sm:block">
          <CertificatesPromo content={content.certificates} />
        </div>
        {/* <SmartAssist /> */}
        <div className="hidden sm:block">
          <FaqSection
            content={content.faq}
            support={{
              email: LEGAL.supportEmail,
              phone: LEGAL.supportPhone,
              hours: LEGAL.supportHours,
            }}
          />
        </div>
      </main>
      <Footer />
      <MobileTabBar />
    </>
  );
}
