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

export const SearchIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const ChevronRightIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const ChevronLeftIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="m15 6-6 6 6 6" />
  </svg>
);
export const ArrowLeftIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
export const ArrowRightIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const PlusIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const CloseIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
export const PencilIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
    <path d="m13.5 6.5 4 4" />
  </svg>
);
export const EditSquareIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
    <path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3.9 1 1-3.9z" />
  </svg>
);
export const EyeIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const TrashIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    <path d="M10 11v5M14 11v5" />
  </svg>
);
export const CopyIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <rect x="9" y="9" width="12" height="12" rx="3" />
    <path d="M5 15V6a3 3 0 0 1 3-3h9" />
  </svg>
);
export const CheckIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="m5 12 5 5L20 7" />
  </svg>
);
export const RefreshIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M20 11A8 8 0 1 0 18 17" />
    <path d="M20 4v7h-7" />
  </svg>
);
export const ShareIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M12 15V3M7 8l5-5 5 5" />
    <path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
  </svg>
);
/** Coin with a circular arrow: "Move" and the money-movement rows. */
export const MoveMoneyIcon = (p: IconProps) => (
  <svg {...stroke(p)}>
    <path d="M20 12a8 8 0 1 1-3-6.2" />
    <path d="M20 4v4h-4" />
    <path d="M14 9.5c-.4-.7-1.2-1-2-1-1.1 0-2 .7-2 1.6 0 2.1 4 1.2 4 3.3 0 .9-.9 1.6-2 1.6-.9 0-1.7-.4-2-1.1M12 7.5v1M12 15v1" />
  </svg>
);

/** Category glyphs for the wallet cards, picked by slug/name keywords. */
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
