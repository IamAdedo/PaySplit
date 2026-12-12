'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { adminTokenStorage } from '@/lib/api';

/**
 * Reads the stored admin token on the client (there is no admin session context).
 * Sends signed-out visitors to /admin/login like the AdminRoute guard does; the
 * admin screens use the token for their API queries.
 */
export function useAdminToken(): string {
  const router = useRouter();
  const [token, setToken] = useState('');

  useEffect(() => {
    const stored = adminTokenStorage.get();
    if (!stored) {
      router.replace('/admin/login');
      return;
    }
    setToken(stored);
  }, [router]);

  return token;
}
