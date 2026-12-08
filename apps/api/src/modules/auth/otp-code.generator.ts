import { randomInt } from 'node:crypto';

import type { OtpCodeGenerator } from './auth.constants';

/** Generates a random 6-digit OTP (tests override this provider). */
export const defaultOtpCodeGenerator: OtpCodeGenerator = () =>
  randomInt(0, 1_000_000).toString().padStart(6, '0');
