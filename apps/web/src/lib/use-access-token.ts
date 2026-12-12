'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { tokenStorage } from '@/lib/api';

/**
 * Reads the stored access token on the client (the reference keeps tokens in a
 * client-side auth context). Sends signed-out visitors to /login like the other
 * ported pages.
 */
export function useAccessToken(): string {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState('');

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setAccessToken(stored.accessToken);
  }, [router]);

  return accessToken;
}
