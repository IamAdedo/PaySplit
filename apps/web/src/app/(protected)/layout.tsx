import type { ReactNode } from 'react';

import { ProtectedRoute } from '@/features/auth/route-guards';

/** App-route layout: every signed-in page sits behind the reference's ProtectedRoute. */
export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}
