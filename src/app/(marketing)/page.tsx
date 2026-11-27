import type { Metadata } from "next";
import Link from "next/link";
import {
  Upload,
  Search,
  Lightbulb,
  Zap,
  MapPin,
  Waves,
  GitBranch,
  ArrowRight,
} from "lucide-react";

// ============================================================================
// SEO METADATA
// ============================================================================

export const metadata: Metadata = {
  title:
    "VELA — Navigate Your Knowledge | AI Knowledge Management for Agencies",
  description:
    "VELA gives freelance agencies instant access to every answer across every client project. Powered by LAMINAR chaos theory. No folders needed.",
  keywords: [
    "knowledge management",
    "agency knowledge base",
    "AI document search",
    "LAMINAR",
    "freelance agency tools",
    "team knowledge platform",
  ],
  openGraph: {
    title: "VELA — Navigate Your Knowledge",
    description:
      "Your team's knowledge, instantly searchable. Powered by chaos theory. No folders needed.",
    url: "https://vela-eight.vercel.app",
    siteName: "VELA",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "VELA — Navigate Your Knowledge",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "VELA — Navigate Your Knowledge",
    description:
      "AI knowledge management for freelance agencies. Powered by chaos theory.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

// ============================================================================
// PAGE COMPONENT (Server Component — no hooks, no state, no "use client")
// ============================================================================

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* ================================================================
          1. NAVIGATION
          ================================================================ */}
      <nav className="bg-[#1B3D5C] border-b border-[#1B3D5C]">
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-6">
          <Link
            href="/"
            className="text-xl font-bold text-[#00BCD4] tracking-tight"
          >
            VELA
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/sign-in"
              className="text-sm font-medium text-white/80 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/sign-up"
              className="text-sm font-medium bg-[#00BCD4] text-white px-5 py-2 rounded-full hover:opacity-90 transition-opacity"
            >
              Start Free
            </Link>
          </div>
        </div>
      </nav>

      {/* ================================================================
          2. HERO
          ================================================================ */}
      <section id="hero" className="bg-white py-20 md:py-28">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight">
            <span className="bg-gradient-to-r from-[#1B3D5C] to-[#00BCD4] bg-clip-text text-transparent">
              Navigate Your Knowledge
            </span>
            <br />
            <span className="text-[#1B3D5C]">
              Find Answers in Seconds, Not Hours
            </span>
          </h1>

          <p className="mt-4 text-lg md:text-xl text-[#1B3D5C]/60 font-medium">
            Stop searching. Start navigating.
          </p>

          <p className="mt-6 text-base md:text-lg text-gray-600 max-w-2xl mx-auto leading-relaxed">
            VELA gives freelance agencies instant access to every answer across
            every client project — no folders, no digging, no lost context.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/sign-up"
              className="inline-flex items-center gap-2 bg-[#00BCD4] text-white font-semibold text-lg px-8 py-4 rounded-full hover:opacity-90 transition-opacity shadow-lg shadow-[#00BCD4]/20"
            >
              Start Your Maiden Voyage — It&apos;s Free
              <ArrowRight className="h-5 w-5" />
            </Link>
          </div>

          <p className="mt-4 text-sm text-gray-400">
            No credit card required. Up and running in under 5 minutes.
          </p>
        </div>
      </section>

      {/* ================================================================
          3. DEMO VIDEO
          ================================================================ */}
      <section id="demo" className="bg-gray-50 py-16 md:py-20">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-center text-2xl md:text-3xl font-bold text-[#1B3D5C] mb-10">
            See VELA in Action
          </h2>
          <div className="relative aspect-video w-full rounded-xl overflow-hidden shadow-2xl border border-[#1B3D5C]/20">
            <iframe
              src="https://www.loom.com/embed/LOOM_SHARE_ID?hide_owner=true&hide_share=true"
              title="VELA knowledge management platform demo"
              className="absolute inset-0 w-full h-full"
              loading="lazy"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* ================================================================
          4. LAMINAR — The Differentiator
          ================================================================ */}
      <section id="laminar" className="bg-[#1B3D5C] py-20 md:py-28">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-16">
            <span className="inline-block bg-gradient-to-r from-[#00BCD4] to-[#00BCD4]/60 text-white text-xs font-bold rounded-full px-4 py-1.5 mb-4 uppercase tracking-wider">
              Powered by Chaos Theory
            </span>
            <h2 className="text-3xl md:text-4xl font-bold text-white">
              Your Knowledge Navigates Itself
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8 md:gap-12">
            {/* Blurb 1 — ARCHIPELAGOS */}
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#00BCD4]/15 mb-4">
                <MapPin className="h-6 w-6 text-[#00BCD4]" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">
                Your knowledge organizes itself
              </h3>
              <p className="text-white/70 text-sm leading-relaxed">
                LAMINAR reads every document you upload and groups them into
                knowledge clusters automatically. No folders. No tags. No manual
                organization. Your project files, SOWs, and client briefs find
                their own islands.
              </p>
            </div>

            {/* Blurb 2 — CURRENTS */}
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#00BCD4]/15 mb-4">
                <GitBranch className="h-6 w-6 text-[#00BCD4]" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">
                See what&apos;s connected before you search
              </h3>
              <p className="text-white/70 text-sm leading-relaxed">
                Patterns emerge across your projects over time. LAMINAR surfaces
                documents that always appear together — the brief that predicts
                the scope creep, the contact that links two clients.
              </p>
            </div>

            {/* Blurb 3 — CASCADE */}
            <div className="text-center md:text-left">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#00BCD4]/15 mb-4">
                <Zap className="h-6 w-6 text-[#00BCD4]" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">
                Know the ripple before it hits
              </h3>
              <p className="text-white/70 text-sm leading-relaxed">
                When a project assumption changes, LAMINAR traces the impact
                across every related document. See what needs updating before the
                client calls.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          5. FEATURES — The Full Fleet
          ================================================================ */}
      <section id="features" className="bg-white py-20 md:py-28">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-center text-3xl md:text-4xl font-bold text-[#1B3D5C] mb-4">
            The Full Fleet
          </h2>
          <p className="text-center text-gray-500 mb-14 max-w-xl mx-auto">
            Everything you need to navigate your agency&apos;s knowledge — from
            upload to insight.
          </p>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<Upload className="h-6 w-6" />}
              title="PORT"
              description="Upload PDFs, text, and markdown. Your cargo arrives instantly."
            />
            <FeatureCard
              icon={<Search className="h-6 w-6" />}
              title="COMPASS"
              description="Full-text search across everything. Real-time, as you type."
            />
            <FeatureCard
              icon={<Lightbulb className="h-6 w-6" />}
              title="LIGHTHOUSE"
              description="Ask a question, get an answer with exact citations from your docs."
            />
            <FeatureCard
              icon={<Waves className="h-6 w-6" />}
              title="LAMINAR"
              description="Chaos theory self-organization. No folders needed."
            />
          </div>
        </div>
      </section>

      {/* ================================================================
          6. SOCIAL PROOF
          ================================================================ */}
      <section id="social-proof" className="bg-gray-50 py-16 md:py-20">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <div className="bg-white rounded-xl border-l-4 border-[#00BCD4] p-8 shadow-sm">
            <p className="text-lg text-[#1B3D5C] font-medium leading-relaxed">
              Built with agency founders during a 30-day sprint. Beta access
              opening for 5-person+ service firms.
            </p>
            <div className="mt-6">
              <Link
                href="/sign-up"
                className="inline-flex items-center gap-2 text-[#00BCD4] font-semibold hover:underline"
              >
                Join the Waitlist
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          7. PRICING TEASER
          ================================================================ */}
      <section id="pricing" className="bg-white py-20 md:py-28">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-center text-3xl md:text-4xl font-bold text-[#1B3D5C] mb-4">
            Start Free. Scale When You&apos;re Ready.
          </h2>
          <p className="text-center text-gray-500 mb-14 max-w-xl mx-auto">
            No credit card to start. Upgrade when your team needs more.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Free */}
            <div className="rounded-xl border border-[#1B3D5C]/20 p-6">
              <h3 className="text-lg font-semibold text-[#1B3D5C]">Free</h3>
              <div className="mt-2 mb-4">
                <span className="text-3xl font-bold text-[#1B3D5C]">$0</span>
                <span className="text-sm text-gray-400">/month</span>
              </div>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>10 documents</li>
                <li>20 LIGHTHOUSE queries / month</li>
                <li>COMPASS search</li>
              </ul>
            </div>

            {/* Individual */}
            <div className="rounded-xl border border-[#1B3D5C]/20 p-6">
              <h3 className="text-lg font-semibold text-[#1B3D5C]">
                Individual
              </h3>
              <div className="mt-2 mb-4">
                <span className="text-3xl font-bold text-[#1B3D5C]">$15</span>
                <span className="text-sm text-gray-400">/month</span>
              </div>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>100 documents</li>
                <li>Unlimited queries</li>
                <li>Full ARCHIPELAGOS + CURRENTS</li>
              </ul>
            </div>

            {/* Team — Featured */}
            <div className="relative rounded-xl border-2 border-[#00BCD4] p-6 bg-gradient-to-b from-[#1B3D5C]/[0.03] to-transparent">
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-[#1B3D5C] to-[#00BCD4] text-white text-xs font-medium px-4 py-1 rounded-full">
                Most Popular
              </span>
              <h3 className="text-lg font-semibold text-[#1B3D5C]">Team</h3>
              <div className="mt-2 mb-4">
                <span className="text-3xl font-bold text-[#1B3D5C]">$25</span>
                <span className="text-sm text-gray-400">/user/month</span>
              </div>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>Unlimited documents</li>
                <li>Unlimited queries (priority)</li>
                <li>Full LAMINAR intelligence</li>
                <li>CASCADE + DEPTHS</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Link
              href="/upgrade"
              className="inline-flex items-center gap-2 bg-[#1B3D5C] text-white font-medium px-8 py-3 rounded-full hover:bg-[#1B3D5C]/90 transition-colors"
            >
              See Full Pricing
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================
          8. FOOTER
          ================================================================ */}
      <footer className="bg-[#1B3D5C] py-12">
        <div className="max-w-5xl mx-auto px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="text-center md:text-left">
              <span className="text-xl font-bold text-[#00BCD4]">VELA</span>
              <p className="text-white/50 text-sm mt-1">
                Navigate Your Knowledge
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-sm">
              <Link
                href="#features"
                className="text-white/70 hover:text-white transition-colors"
              >
                Features
              </Link>
              <Link
                href="/upgrade"
                className="text-white/70 hover:text-white transition-colors"
              >
                Pricing
              </Link>
              <Link
                href="/help"
                className="text-white/70 hover:text-white transition-colors"
              >
                Help Center
              </Link>
              <Link
                href="/sign-in"
                className="text-white/70 hover:text-white transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/sign-up"
                className="text-white/70 hover:text-white transition-colors"
              >
                Sign Up
              </Link>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-white/10 text-center text-sm text-white/30">
            &copy; 2026 VELA. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

// ============================================================================
// FEATURE CARD COMPONENT
// ============================================================================

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-[#1B3D5C]/10 p-6 hover:border-[#00BCD4]/40 hover:shadow-md transition-all">
      <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#00BCD4]/10 text-[#00BCD4] mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#1B3D5C] mb-2">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
    </div>
  );
}
