import { Navbar } from "@/components/layout/Navbar";
import { HeroSection } from "@/components/home/HeroSection";
import { PremiumProcess } from "@/components/home/PremiumProcess";
import { HomeHighlights } from "@/components/home/HomeHighlights";

export const metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <main className="site-shell">
      <Navbar />
      <HeroSection />
      <PremiumProcess />
      <HomeHighlights />
    </main>
  );
}
