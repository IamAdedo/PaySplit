import { Injectable } from '@nestjs/common';

import type { BreachedPasswordChecker } from './auth.constants';

// Small local denylist used in fake mode; the real adapter checks Have I Been
// Pwned via k-anonymity in `real` mode (wired with the other adapters).
const COMMON_BREACHED = new Set([
  'password123',
  'password1234',
  'qwertyuiop',
  '1234567890',
  'letmein123',
]);

@Injectable()
export class StaticBreachedPasswordChecker implements BreachedPasswordChecker {
  isBreached(password: string): Promise<boolean> {
    return Promise.resolve(COMMON_BREACHED.has(password.toLowerCase()));
  }
}
