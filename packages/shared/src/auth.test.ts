import { describe, expect, it } from 'vitest';

import {
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  refreshTokenSchema,
  resendOtpSchema,
  resetPasswordSchema,
  setPasswordSchema,
  signupSchema,
  stepUpVerifySchema,
  verifyEmailLinkSchema,
  verifyOtpSchema,
} from './index';

describe('auth schemas', () => {
  const validSignup = {
    firstName: 'Sola',
    lastName: 'Adeyemi',
    email: 'user@example.test',
  };

  it('accepts a valid signup payload', () => {
    expect(signupSchema.safeParse(validSignup).success).toBe(true);
  });

  it('rejects invalid signup payloads', () => {
    expect(signupSchema.safeParse({ ...validSignup, email: 'not-an-email' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...validSignup, firstName: '  ' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...validSignup, lastName: '' }).success).toBe(false);
    expect(signupSchema.safeParse({ email: validSignup.email }).success).toBe(false);
  });

  it('validates the set-password payload', () => {
    expect(setPasswordSchema.safeParse({ password: 'correct-horse-battery' }).success).toBe(true);
    expect(setPasswordSchema.safeParse({ password: 'short' }).success).toBe(false);
  });

  it('validates the email verification link token', () => {
    expect(verifyEmailLinkSchema.safeParse({ token: 'header.payload.signature' }).success).toBe(
      true,
    );
    expect(verifyEmailLinkSchema.safeParse({ token: '' }).success).toBe(false);
    expect(verifyEmailLinkSchema.safeParse({}).success).toBe(false);
  });

  it('enforces the password length policy', () => {
    expect(passwordSchema.safeParse('123456789').success).toBe(false);
    expect(passwordSchema.safeParse('1234567890').success).toBe(true);
    expect(passwordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('validates login, OTP, resend and refresh payloads', () => {
    expect(loginSchema.safeParse({ email: 'user@example.test', password: 'x' }).success).toBe(true);
    expect(
      loginSchema.safeParse({ email: 'user@example.test', password: 'x', remember: true }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ email: 'user@example.test', password: '' }).success).toBe(false);

    expect(verifyOtpSchema.safeParse({ email: 'user@example.test', code: '123456' }).success).toBe(
      true,
    );
    expect(verifyOtpSchema.safeParse({ email: 'user@example.test', code: '12345' }).success).toBe(
      false,
    );
    expect(verifyOtpSchema.safeParse({ email: 'user@example.test', code: 'abcdef' }).success).toBe(
      false,
    );

    expect(resendOtpSchema.safeParse({ email: 'user@example.test' }).success).toBe(true);
    expect(refreshTokenSchema.safeParse({ refreshToken: 'token' }).success).toBe(true);
    expect(refreshTokenSchema.safeParse({}).success).toBe(true);
    expect(refreshTokenSchema.safeParse({ refreshToken: '' }).success).toBe(false);
    expect(stepUpVerifySchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(stepUpVerifySchema.safeParse({ code: '12345' }).success).toBe(false);
  });

  it('validates forgot/reset password payloads', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'user@example.test' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        email: 'user@example.test',
        code: '123456',
        password: 'correct-horse-battery',
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        email: 'user@example.test',
        code: '12345',
        password: 'correct-horse-battery',
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        email: 'user@example.test',
        code: '123456',
        password: 'short',
      }).success,
    ).toBe(false);
  });
});
