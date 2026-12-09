import Link from 'next/link';

function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 30" className={className} aria-hidden="true">
      <circle cx="15" cy="15" r="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <line
        x1="6"
        y1="6"
        x2="24"
        y2="24"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowRight({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path
        d="M2.5 8h10M9 4.5 12.5 8 9 11.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StoreButton({
  store,
  caption,
  label,
  icon,
}: {
  store: string;
  caption: string;
  label: string;
  icon: 'apple' | 'play';
}) {
  return (
    <a
      href={`#${store}`}
      className="flex w-[178px] items-center justify-center gap-[6px] rounded-[20px] bg-[#121212] px-[20px] py-[10px]"
      aria-label={`${caption} ${label}`}
    >
      {icon === 'apple' ? (
        <svg viewBox="0 0 24 28" className="size-[28px] shrink-0" aria-hidden="true">
          <path
            fill="#ffffff"
            d="M19.7 14.8c0-3 2.5-4.5 2.6-4.6-1.4-2.1-3.6-2.4-4.4-2.4-1.9-.2-3.6 1.1-4.6 1.1-1 0-2.4-1.1-4-1.1-2 0-3.9 1.2-5 3-2.1 3.7-.5 9.1 1.5 12.1 1 1.4 2.2 3 3.8 3 1.5 0 2.1-1 4-1s2.4 1 4 1 2.7-1.5 3.7-2.9c1.2-1.7 1.6-3.4 1.7-3.5-.1-.1-3.3-1.3-3.3-4.7ZM16.6 5.9c.8-1 1.4-2.4 1.2-3.9-1.2.1-2.7.8-3.6 1.9-.8.9-1.5 2.4-1.3 3.8 1.4.1 2.8-.7 3.7-1.8Z"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-[24px] shrink-0" aria-hidden="true">
          <path
            fill="#34a853"
            d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.6 2.3Z"
          />
          <path
            fill="#4285f4"
            d="m16.1 15.8-3.1-3.1v-.2l3.1-3.1.1.1 4.2 2.4c1.2.7 1.2 1.8 0 2.5l-4.2 2.4-.1.1Z"
          />
          <path fill="#fbbc04" d="m16.2 15.7-3.2-3.2-9.4 9.4c.4.4 1.1.5 1.8.1l10.8-6.3" />
          <path fill="#ea4335" d="M16.2 8.3 5.4 2.1c-.7-.4-1.4-.3-1.8.1l9.4 9.4 3.2-3.3Z" />
        </svg>
      )}
      <span className="flex flex-col items-start">
        <span className="text-[11px] leading-[1.3] text-[#b3b3b3]">{caption}</span>
        <span className="text-[16px] font-medium leading-[1.5] text-white">{label}</span>
      </span>
    </a>
  );
}

function DashboardMockup() {
  return (
    <div className="relative mx-auto mt-16 w-full max-w-[1000px]">
      <div className="rounded-t-[28px] border border-white/10 bg-[#0d0d0d] p-3 pb-0 shadow-[0_40px_120px_rgba(51,167,245,0.25)]">
        <div className="mx-auto mb-3 h-1.5 w-24 rounded-full bg-white/10" />
        <div className="grid gap-4 rounded-t-[18px] bg-[#f7f8f9] p-6 text-slate-900 md:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Available balance</p>
                <p className="text-3xl font-semibold">₦190,000.00</p>
              </div>
              <div className="flex size-12 items-center justify-center rounded-2xl bg-[#33a7f5] text-white">
                <BrandMark className="size-6" />
              </div>
            </div>
            <div className="rounded-2xl bg-[#101828] p-5 text-white">
              <p className="text-xs text-slate-400">December split</p>
              <p className="mt-1 text-2xl font-medium">₦410,000.00</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-300">
                <span>Mother · ₦100,000</span>
                <span>Brother · ₦50,000</span>
                <span>Savings · ₦200,000</span>
                <span>Destination A · 10%</span>
              </div>
            </div>
          </div>
          <div className="space-y-3">
            {[
              ['Salary received', '₦600,000.00', 'text-emerald-600'],
              ['Payouts complete', '₦410,000.00', 'text-slate-900'],
              ['Kept in your account', '₦190,000.00', 'text-slate-900'],
            ].map(([label, amount, tone]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className={`text-lg font-medium ${tone}`}>{amount}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-black text-white">
      <div className="pointer-events-none absolute -left-40 bottom-0 size-[900px] rounded-full bg-[#33a7f5] opacity-30 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-10 size-[700px] rounded-full bg-[#33a7f5] opacity-20 blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black to-[#121212]" />

      <header className="relative z-[2] flex items-center justify-between px-[50px] py-[21px]">
        <div className="flex w-[240px] items-center gap-[9px]">
          <BrandMark className="size-[30px] text-white" />
          <span className="text-[16px] font-medium">Paysplit</span>
        </div>

        <nav className="hidden items-center gap-[40px] text-[16px] text-[#faf9f6] md:flex">
          <a href="#about" className="hover:text-[#33a7f5]">
            About PaySplit
          </a>
          <a href="#blog" className="hover:text-[#33a7f5]">
            Blog
          </a>
          <a href="#contact" className="hover:text-[#33a7f5]">
            Contact
          </a>
        </nav>

        <div className="flex w-[240px] items-center justify-between">
          <Link
            href="/login"
            className="flex h-[60px] items-center gap-2 rounded-xl px-4 text-[14px] text-white hover:bg-white/5"
          >
            Login
            <ArrowRight className="size-4" />
          </Link>
          <Link
            href="/signup"
            className="flex h-[60px] items-center gap-2 rounded-xl bg-[#33a7f5] px-4 text-[14px] text-white hover:bg-[#2b93d8]"
          >
            Get Started
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </header>

      <main className="relative z-[1] px-14 pb-0 pt-[70px]">
        <div className="flex flex-col gap-[33px]">
          <h1
            className="max-w-[880px] text-[clamp(40px,6vw,70px)] font-normal leading-[0.95] text-white"
            style={{ fontFamily: 'var(--font-arimo)' }}
          >
            We automate salary partitions that ignite financial clarity.
          </h1>
          <div className="flex flex-wrap gap-[8px]">
            <StoreButton
              store="app-store"
              caption="Download on the"
              label="App Store"
              icon="apple"
            />
            <StoreButton
              store="google-play"
              caption="Download on the"
              label="Google play"
              icon="play"
            />
          </div>
        </div>

        <DashboardMockup />
      </main>
    </div>
  );
}
