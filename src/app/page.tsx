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
      {/* Phones get their own order, so the first screens answer "what is
          this and what do I do": the hero, the featured programme film,
          the programmes, then the tools — the rest follows. From `sm` up it is the page as it was
          (`order` does nothing outside the phone's flex column). */}
      <main className="flex flex-col sm:block">
        <div className="order-1">
          <Hero
            images={heroImages}
            content={content.hero}
            quickLinks={[
              { label: content.journey.heading, href: "#journey", opens: "journey" },
              { label: content.path.heading, href: "#how-it-works", opens: "path" },
            ]}
            journey={{ heading: content.journey.heading, cards: content.journey.cards }}
            path={{ heading: content.path.heading, steps: content.path.steps }}
          />
        </div>
        {/* Phones read Making of a Legend in the hero's popup instead. */}
        <div className="order-5 hidden sm:block">
          <JourneySection content={content.journey} />
        </div>
        <div className="order-2">
          <LegendsVideo featured={featuredProgramme} heading={content.film.heading} />
        </div>
        <div className="order-3">
          <ProgramsSection
            doctors={selectDisplayDoctors(doctors).map(publicDoctor)}
            programs={programs.map(publicProgram)}
            content={content.programmes}
          />
        </div>
        <div className="order-4 sm:hidden">
          <MobileGrowthTools
            certificateLabel="Certificate"
            faqLabel="FAQs"
            certificate={{ content: content.certificates, recipientName }}
            faq={{
              content: content.faq,
              support: { email: LEGAL.supportEmail, phone: LEGAL.supportPhone, hours: LEGAL.supportHours },
            }}
          />
        </div>
        {/* Phones read Your Path into LoM in the hero's popup instead. */}
        <div className="order-6 hidden sm:block">
          <HowItWorks
            eyebrow={content.path.eyebrow}
            heading={content.path.heading}
            steps={content.path.steps}
            emptyText={COMING_SOON}
          />
        </div>
        <div className="order-7">
          <HomeRoiSection content={content.roi} />
        </div>
        {/* Phones open the Certificate and the FAQs from Growth tools instead. */}
        <div className="order-8 hidden sm:block">
          <CertificatesPromo content={content.certificates} />
        </div>
        {/* <SmartAssist /> */}
        <div className="order-9 hidden sm:block">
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
