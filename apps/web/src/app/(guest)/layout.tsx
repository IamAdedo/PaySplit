import type { ReactNode } from 'react';

import { GuestRoute } from '@/features/auth/route-guards';

/** Public auth pages: signed-in visitors are sent home, like the reference's GuestRoute. */
export default function GuestLayout({ children }: { children: ReactNode }) {
  return <GuestRoute>{children}</GuestRoute>;
}
