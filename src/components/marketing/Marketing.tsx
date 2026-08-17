"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Brand } from "@/components/Brand";

type MarketingActions = {
  onGetStarted: () => void | Promise<void>;
  starting?: boolean;
  startError?: string | null;
};

function Ribbon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 880 610" className={className} fill="none">
      <defs>
        <linearGradient id="landing-ribbon" x1="96" y1="80" x2="808" y2="530" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f9d53f" />
          <stop offset=".34" stopColor="#ff9c86" />
          <stop offset=".68" stopColor="#f45caf" />
          <stop offset="1" stopColor="#ffcd45" />
        </linearGradient>
      </defs>
      <path
        d="M151 146c87 10 176-109 222-78 44 30-50 167-151 184-106 18-88-44-17-17 93 36 178-95 271-128 82-29 157-13 153 34-6 70-196 74-263 181-68 108-13 207 89 211 93 4 184-68 259-49 36 9 57 35 55 61"
        stroke="url(#landing-ribbon)"
        strokeWidth="54"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketingHome({
  onGetStarted,
  onLearnMore,
  starting = false,
  startError = null,
}: MarketingActions & { onLearnMore: () => void }) {
  return (
    <main className="marketing-home">
      <div className="marketing-gradient-strip">
        <button type="button" className="marketing-outline-button" onClick={onLearnMore}>
          Learn More <ArrowRight aria-hidden />
        </button>
      </div>

      <div className="marketing-home-stage">
        <Image
          aria-hidden
          src="/marketing-world-map.png"
          alt=""
          width={1366}
          height={768}
          priority
          className="marketing-world-map"
        />
        <Ribbon className="marketing-home-ribbon" />
        <Brand className="marketing-home-brand" />
        <h1>Simplifying the<br />world</h1>
        <button
          type="button"
          className="marketing-primary-button"
          onClick={onGetStarted}
          disabled={starting}
        >
          {starting ? "Starting…" : "Get Started"}
        </button>
        {startError && (
          <p role="alert" className="marketing-start-error">
            {startError}
          </p>
        )}
      </div>
    </main>
  );
}

function PhoneArt() {
  return (
    <div className="marketing-phone-art" aria-hidden>
      <Ribbon className="marketing-about-ribbon" />
      <svg viewBox="0 0 430 430" className="marketing-phone-svg" fill="none">
        <defs>
          <linearGradient id="phone-screen" x1="68" y1="60" x2="342" y2="377" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffc4ea" />
            <stop offset="1" stopColor="#f7a8d0" />
          </linearGradient>
          <linearGradient id="hand-fill" x1="239" y1="194" x2="376" y2="390" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ff94be" />
            <stop offset="1" stopColor="#ffd05b" />
          </linearGradient>
        </defs>
        <g transform="rotate(-8 180 216)">
          <rect x="94" y="70" width="168" height="301" rx="30" fill="#75556f" />
          <rect x="104" y="81" width="148" height="279" rx="22" fill="url(#phone-screen)" stroke="#161616" strokeWidth="2.5" />
          <path d="M154 91h48" stroke="#171717" strokeWidth="5" strokeLinecap="round" />
          <circle cx="177" cy="341" r="9" fill="#f8c3df" stroke="#171717" strokeWidth="2.5" />
          <path d="M156 170l-24 112M207 130l-42 168M225 158l-31 119" stroke="#171717" strokeWidth="2" strokeLinecap="round" />
        </g>
        <path d="M224 194c17-13 34 18 48 45-3-24 14-31 26-16l16 25c-4-20 16-28 28-11l14 22c0-15 18-17 27-3 25 38 33 81 11 112-21 31-48 44-79 30-41-18-75-57-96-93-20-35-32-93-15-111 6-7 13-7 20 0z" fill="url(#hand-fill)" stroke="#e88aa0" strokeWidth="2" />
        <path d="M273 239l21 40M314 247l18 34M355 264l12 25" stroke="#171717" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

const FEATURES = [
  ["Credit Access", "Get started with banking and build a roadmap"],
  ["Personalized Financial Education", "Learning that is tailored to your personal journey"],
  ["Remittance Optimizer", "Compare services to get the best exchange rates"],
] as const;

export function MarketingAbout({
  onGetStarted,
  onBack,
  starting = false,
  startError = null,
}: MarketingActions & { onBack: () => void }) {
  return (
    <main className="marketing-about">
      <section className="marketing-about-intro">
        <button type="button" onClick={onBack} className="marketing-back-button">
          <ArrowLeft aria-hidden /> Home
        </button>
        <h1>We Make<br />Financial Literacy<br />More Accessible</h1>
        <p>Designed for immigrants and newcomers<br className="hidden sm:block" /> navigating the U.S. financial system</p>
        <PhoneArt />
      </section>

      <section className="marketing-feature-panel" aria-label="What Landing offers">
        <div className="marketing-feature-list">
          {FEATURES.map(([title, description]) => (
            <article className="marketing-feature" key={title}>
              <h2>{title}</h2>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <div className="marketing-about-actions">
          <button
            type="button"
            className="marketing-primary-button"
            onClick={onGetStarted}
            disabled={starting}
          >
            {starting ? "Starting…" : "Get Started"}
          </button>
          <Brand className="marketing-about-brand" />
        </div>
        {startError && (
          <p role="alert" className="marketing-about-start-error">
            {startError}
          </p>
        )}
      </section>
    </main>
  );
}
