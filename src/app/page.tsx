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
  const [programs, doctors, heroImages, featuredProgramme] = await Promise.all([
    fetchCoursesFromBackend(),
    fetchDoctorsFromBackend(),
    fetchHeroImagesFromBackend(),
    fetchFeaturedProgrammeFromBackend(),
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
        <Hero images={heroImages} />
        <JourneySection />
        <LegendsVideo featured={featuredProgramme} />
        <ProgramsSection
          doctors={selectDisplayDoctors(doctors).map(publicDoctor)}
          programs={programs.map(publicProgram)}
        />
        <HowItWorks />
        <HomeRoiSection />
        <CertificatesPromo />
        {/* <SmartAssist /> */}
        <FaqSection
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
