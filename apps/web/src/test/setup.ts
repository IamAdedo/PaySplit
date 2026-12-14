import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

import { tokenStorage } from '@/lib/api';

beforeEach(() => {
  // Access tokens live in sessionStorage and the step-up token in memory; both
  // must not leak between tests.
  tokenStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});
