import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminTokenStorage, tokenStorage } from '@/lib/api';

import { AdminRoute, GuestRoute, ProtectedRoute } from './route-guards';

// A stable router object: a fresh one per render can retrigger redirect effects.
const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/dashboard',
}));

const TOKENS = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  tokenType: 'Bearer' as const,
  expiresInSeconds: 900,
};

describe('route guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  describe('ProtectedRoute', () => {
    it('redirects signed-out visitors to login with a return path', async () => {
      render(
        <ProtectedRoute>
          <p>Secret page</p>
        </ProtectedRoute>,
      );

      await waitFor(() =>
        expect(mockRouter.replace).toHaveBeenCalledWith('/login?from=%2Fdashboard'),
      );
      expect(screen.queryByText('Secret page')).not.toBeInTheDocument();
    });

    it('renders children when a session token is stored', async () => {
      tokenStorage.set(TOKENS);

      render(
        <ProtectedRoute>
          <p>Secret page</p>
        </ProtectedRoute>,
      );

      expect(await screen.findByText('Secret page')).toBeInTheDocument();
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });
  });

  describe('GuestRoute', () => {
    it('sends signed-in visitors to their home', async () => {
      tokenStorage.set(TOKENS);

      render(
        <GuestRoute>
          <p>Login form</p>
        </GuestRoute>,
      );

      await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/dashboard'));
    });

    it('renders children when signed out', async () => {
      render(
        <GuestRoute>
          <p>Login form</p>
        </GuestRoute>,
      );

      expect(await screen.findByText('Login form')).toBeInTheDocument();
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });
  });

  describe('AdminRoute', () => {
    it('redirects visitors without an admin token to the admin login', async () => {
      render(
        <AdminRoute>
          <p>Admin console</p>
        </AdminRoute>,
      );

      await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/admin/login'));
      expect(screen.queryByText('Admin console')).not.toBeInTheDocument();
    });

    it('renders children when an admin token is stored', async () => {
      adminTokenStorage.set('admin-token');

      render(
        <AdminRoute>
          <p>Admin console</p>
        </AdminRoute>,
      );

      expect(await screen.findByText('Admin console')).toBeInTheDocument();
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });
  });
});
