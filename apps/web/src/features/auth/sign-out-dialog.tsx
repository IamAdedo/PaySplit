'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { CornerDialog } from '@/components/ui/corner-dialog';
import { api, tokenStorage } from '@/lib/api';

/** "Sign out of Paysplit?" - the session is cleared even if the logout call fails. */
export function SignOutDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const signOut = useMutation({
    mutationFn: async () => {
      const tokens = tokenStorage.get();
      if (tokens) {
        await api.logout(tokens.refreshToken);
      }
    },
    onSettled: () => {
      tokenStorage.clear();
      router.replace('/login');
    },
  });

  return (
    <CornerDialog label="Sign out of Paysplit?" onClose={onClose} isBusy={signOut.isPending}>
      <div className="px-5 pb-5 pt-5">
        <h2 className="text-base font-semibold text-ink">Sign out of Paysplit?</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          If you sign out you&apos;ll need to sign in again to access your account.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-border-subtle px-5 py-4">
        <Button
          variant="secondary"
          className="h-11 text-sm"
          onClick={onClose}
          disabled={signOut.isPending}
        >
          Cancel
        </Button>
        <Button
          className="h-11 text-sm"
          isLoading={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          Sign out
        </Button>
      </div>
    </CornerDialog>
  );
}
