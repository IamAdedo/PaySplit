export const OTP_CODE_GENERATOR = Symbol('OTP_CODE_GENERATOR');
export const BREACHED_PASSWORD_CHECKER = Symbol('BREACHED_PASSWORD_CHECKER');

export type OtpCodeGenerator = () => string;

export interface BreachedPasswordChecker {
  isBreached(password: string): Promise<boolean>;
}

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCK_MS = 15 * 60 * 1000;
export const OTP_RESEND_WINDOW_MS = 15 * 60 * 1000;
export const OTP_MAX_SENDS = 3;
