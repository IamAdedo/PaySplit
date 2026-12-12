import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const stroke = ({ size = 20, ...props }: IconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

export const ChevronRightIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const PlusIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const EyeIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon = ({ size = 28 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.8 3.8M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </svg>
);

export const ArrowUpIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 19V5M5 12l7-7 7 7" />
  </svg>
);

export const ArrowRightIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="m5 12 5 5L20 7" />
  </svg>
);

export const SearchIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const ExportIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M12 3v12M7 8l5-5 5 5" />
    <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
  </svg>
);

export const BellIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

/* ------------------------------ wallet category glyphs ------------------------------ */

export const PlaneIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M10.5 19.5 12 22l1.5-2.5V15l7 3v-2.5L13.5 11V5a1.5 1.5 0 0 0-3 0v6l-7 4.5V18l7-3z" />
  </svg>
);

export const PulseIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M3 13h4l2-4 3 7 2-4h7" />
  </svg>
);

export const PocketIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M4 11h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
    <path d="M6 11a6 6 0 0 1 12 0" />
    <path d="M9 6.5 12 11l3-4.5" />
  </svg>
);

export const HomeIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M3 11 12 4l9 7" />
    <path d="M5 10v10h14V10" />
    <path d="M10 20v-5h4v5" />
  </svg>
);

export const BookIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z" />
    <path d="M4 21V5" />
  </svg>
);

export const WalletIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M4 7a2 2 0 0 1 2-2h12v4" />
    <rect x="4" y="7" width="16" height="12" rx="2" />
    <path d="M16 13h.01" />
  </svg>
);
