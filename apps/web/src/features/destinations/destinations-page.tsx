'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { BeneficiariesTab } from '@/features/beneficiaries/components/BeneficiariesTab';
import { WalletsTab } from '@/features/wallets/components/WalletsTab';

import { PageHeader, Panel, SegmentedControl } from './components/controls';

export type DestinationTab = 'wallets' | 'beneficiaries';

const TAB_OPTIONS = [
  { value: 'wallets', label: 'Wallets' },
  { value: 'beneficiaries', label: 'Beneficiary' },
] as const;

/**
 * The reference keeps the tab in the URL (?tab=beneficiaries) so back/refresh keep it.
 * Next gives us the initial tab from the server page; switching updates the URL on
 * /destinations and moves between /wallet and /beneficiaries elsewhere.
 */
export function DestinationsPage({ initialTab = 'wallets' }: { initialTab?: DestinationTab }) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<DestinationTab>(initialTab);

  useEffect(() => setTab(initialTab), [initialTab]);

  const changeTab = (next: DestinationTab) => {
    setTab(next);
    if (pathname === '/destinations') {
      router.replace(next === 'wallets' ? '/destinations' : '/destinations?tab=beneficiaries');
      return;
    }
    router.push(next === 'wallets' ? '/wallet' : '/beneficiaries');
  };

  const tabs = (
    <SegmentedControl
      ariaLabel="Destination type"
      value={tab}
      onChange={changeTab}
      options={TAB_OPTIONS}
      className="self-start p-1.5"
    />
  );

  return (
    <>
      <PageHeader
        title="Destinations"
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Destinations' }]}
      />
      <Panel>
        {tab === 'wallets' ? <WalletsTab tabs={tabs} /> : <BeneficiariesTab tabs={tabs} />}
      </Panel>
    </>
  );
}
