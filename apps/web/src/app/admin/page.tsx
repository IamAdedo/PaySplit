import { AdminConsole } from '@/components/admin/admin-console';
import { AdminRoute } from '@/features/auth/route-guards';

export default function AdminPage() {
  return (
    <AdminRoute>
      <main className="min-h-screen bg-[#f7f8f9] px-4 py-8 text-[#171918] md:px-10">
        <AdminConsole />
      </main>
    </AdminRoute>
  );
}
