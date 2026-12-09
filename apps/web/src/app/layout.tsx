import type { Metadata } from 'next';
import { Arimo, Inter } from 'next/font/google';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';

import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const arimo = Arimo({ subsets: ['latin'], variable: '--font-arimo' });

export const metadata: Metadata = {
  title: 'PaySplit',
  description: 'Pay yourself and your people first, automatically.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${arimo.variable}`}>
      <body className="min-h-screen bg-slate-50 font-[family-name:var(--font-inter)] text-slate-900 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
