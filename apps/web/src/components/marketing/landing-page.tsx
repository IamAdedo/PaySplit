import Link from 'next/link';

import { PaySplitLogo } from '@/components/ui/pay-split-logo';

const ArrowRight = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

const SUPPORT_EMAIL: string | undefined = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || undefined;

const FEATURES = [
  {
    title: 'Split rules',
    body: 'Decide once how every salary is shared: a fixed amount or a percentage for each destination.',
  },
  {
    title: 'Savings wallets',
    body: 'Ring-fence money for rent, emergencies or a goal, and watch each wallet grow every payday.',
  },
  {
    title: 'Beneficiaries',
    body: 'Send support to family and pay recurring bills automatically, straight from your salary.',
  },
];

/**
 * The hero image (1024A-569, transparent background) contains the headline, the store badges
 * and the laptop, so it spans the full width under the nav. On phones it is enlarged so the
 * headline stays readable, and the laptop is cropped on the right.
 */
export function LandingPage() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0A0A0B] text-white">
      {/* Blue glow, bottom-left */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_60%_at_0%_100%,rgba(30,110,190,0.45),transparent_70%),linear-gradient(to_bottom,#111113_0%,#050506_60%)]"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1440px]">
        <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr] lg:px-12 lg:py-[22px]">
          <Link
            href="/"
            aria-label="Paysplit home"
            className="flex w-fit shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-light"
          >
            <PaySplitLogo
              variant="brand"
              showWordmark
              size={24}
              className="gap-2"
              wordmarkClassName="text-[15px] font-medium tracking-normal"
            />
          </Link>

          <nav
            aria-label="Main"
            className="hidden items-center gap-9 text-[15px] text-white md:flex"
          >
            <a href="#about" className="rounded transition-colors hover:text-white/70">
              About PaySplit
            </a>
            <a href="#contact" className="rounded transition-colors hover:text-white/70">
              Contact
            </a>
          </nav>

          <div className="flex items-center justify-end gap-3 sm:gap-7">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm text-white transition-colors hover:text-white/70"
            >
              Login{' '}
              <span className="hidden sm:inline-flex">
                <ArrowRight />
              </span>
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-light px-3.5 text-sm text-white transition-colors hover:bg-brand-light-hover sm:h-[52px] sm:px-[15px]"
            >
              Get Started{' '}
              <span className="hidden sm:inline-flex">
                <ArrowRight />
              </span>
            </Link>
          </div>
        </header>

        <main className="relative pt-12 sm:pt-0">
          {/* The headline is part of the hero image; this copy is for screen readers and search engines. */}
          <h1 className="sr-only">We automate salary partitions that ignite financial clarity.</h1>
          <img
            src="/landing-hero.webp"
            srcSet="/landing-hero-640.webp 640w, /landing-hero.webp 1024w"
            sizes="(min-width: 640px) 100vw, 175vw"
            alt="PaySplit dashboard on a laptop, with App Store and Google Play download badges"
            width={1024}
            height={569}
            fetchPriority="high"
            decoding="async"
            draggable={false}
            className="block h-auto w-[175%] max-w-none select-none sm:w-full"
          />

          <section
            id="about"
            aria-labelledby="about-title"
            className="scroll-mt-6 px-5 pb-20 pt-16 sm:px-8 lg:px-12"
          >
            <h2
              id="about-title"
              className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              Your salary, split the moment it lands
            </h2>
            <p className="mt-4 max-w-2xl text-base text-white/70 sm:text-lg">
              PaySplit gives you a dedicated salary account. When your pay arrives, your split rules
              run automatically: savings are set aside, bills are paid and the people you support
              are sent their share, before you have a chance to spend it.
            </p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-3">
              {FEATURES.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
                >
                  <h3 className="text-lg font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-white/70">{feature.body}</p>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <footer
          id="contact"
          className="flex flex-col gap-3 border-t border-white/10 px-5 py-8 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12"
        >
          <p>Ac {new Date().getFullYear()} PaySplit. All rights reserved.</p>
          {SUPPORT_EMAIL ? (
            <p>
              Questions? Contact us at{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-medium text-white underline underline-offset-4 hover:text-white/80"
              >
                {SUPPORT_EMAIL}
              </a>
            </p>
          ) : (
            <Link
              href="/signup"
              className="font-medium text-white underline underline-offset-4 hover:text-white/80"
            >
              Create your PaySplit account
            </Link>
          )}
        </footer>
      </div>
    </div>
  );
}
