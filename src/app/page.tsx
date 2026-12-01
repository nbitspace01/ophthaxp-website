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
      <main>
        <Hero images={heroImages} content={content.hero} />
        <JourneySection content={content.journey} />
        <LegendsVideo featured={featuredProgramme} heading={content.film.heading} />
        <ProgramsSection
          doctors={selectDisplayDoctors(doctors).map(publicDoctor)}
          programs={programs.map(publicProgram)}
          content={content.programmes}
        />
        <HowItWorks
          eyebrow={content.path.eyebrow}
          heading={content.path.heading}
          steps={content.path.steps}
          emptyText={COMING_SOON}
        />
        <HomeRoiSection content={content.roi} />
        <CertificatesPromo content={content.certificates} />
        {/* <SmartAssist /> */}
        <FaqSection
          content={content.faq}
          support={{
            email: LEGAL.supportEmail,
            phone: LEGAL.supportPhone,
            hours: LEGAL.supportHours,
          }}
        />
      </main>
      <Footer />
    </>
  );
}
