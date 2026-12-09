import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';

/**
 * Auth screen shell matching the Figma modal: white 20px card, brand mark,
 * title/subtitle, form slot and an optional footer.
 */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f7f8f9] px-4 py-12">
      <div className="pointer-events-none absolute -left-40 top-0 size-[600px] rounded-full bg-[#84caff] opacity-40 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 size-[500px] rounded-full bg-[#121212] opacity-10 blur-[120px]" />

      <div className="relative w-full max-w-[480px]">
        <Link href="/" className="mb-6 flex items-center justify-center gap-[9px] text-[#171918]">
          <BrandMark className="size-8" />
          <span className="text-[18px] font-medium">Paysplit</span>
        </Link>

        <div className="rounded-[20px] bg-white p-6 shadow-[0px_20px_24px_-4px_rgba(16,24,40,0.1),0px_8px_8px_-4px_rgba(16,24,40,0.04)]">
          <div className="flex flex-col items-center gap-4 pb-5">
            <BrandMark className="size-12 text-[#171918]" />
            <div className="space-y-1 text-center">
              <h1 className="text-[24px] font-medium leading-7 text-black">{title}</h1>
              <p className="text-[14px] text-[#475467]">{subtitle}</p>
            </div>
          </div>

          {children}

          {footer ? (
            <div className="mt-6 border-t border-[#e4e7ec] pt-5 text-center text-[16px] text-[#6c6c6c]">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
