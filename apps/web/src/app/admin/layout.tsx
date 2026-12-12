import type { ReactNode } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { AdminRoute } from '@/features/auth/route-guards';

/** Admin console: guarded by the admin token, then wrapped in the board shell. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminRoute>
      <AdminShell>{children}</AdminShell>
    </AdminRoute>
  );
}
