import type { ReactNode } from 'react';

import type { SetupStepId } from '../setup.types';

const icon = (path: ReactNode) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);

export const SETUP_STEPS: Array<{
  id: SetupStepId;
  title: string;
  subtitle: string;
  icon: ReactNode;
}> = [
  {
    id: 'income',
    title: 'Income',
    subtitle: 'Salary Info',
    icon: icon(
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>,
    ),
  },
  {
    id: 'wallet',
    title: 'Wallets',
    subtitle: 'Savings Pocket',
    icon: icon(
      <>
        <path d="M9 3h6l-1.5 3h-3z" />
        <path d="M10.5 6C6 8 4 12 4 15.5 4 19 7 21 12 21s8-2 8-5.5C20 12 18 8 13.5 6" />
        <path d="M12 11v6M14 12.5h-2.75a1.25 1.25 0 0 0 0 2.5h1.5a1.25 1.25 0 0 1 0 2.5H10" />
      </>,
    ),
  },
  {
    id: 'beneficiary',
    title: 'Recipients',
    subtitle: 'Beneficiary',
    icon: icon(
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </>,
    ),
  },
  {
    id: 'rule',
    title: 'Rules',
    subtitle: 'Split Strategy',
    icon: icon(
      <>
        <circle cx="12" cy="5" r="2" />
        <circle cx="5" cy="17" r="2" />
        <circle cx="19" cy="17" r="2" />
        <path d="M10.3 6.2 6.4 15.2M13.7 6.2l3.9 9M7 18.5h10" />
      </>,
    ),
  },
];
