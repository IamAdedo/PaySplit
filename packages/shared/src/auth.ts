import { z } from 'zod';

/** Minimum password policy (PRD S1): at least 10 characters. */
export const passwordSchema = z
  .string()
  .min(10, 'password must be at least 10 characters')
  .max(128, 'password must be at most 128 characters');

export const emailSchema = z.email('invalid email');

export const phoneSchema = z.string().regex(/^\+?[0-9]{7,15}$/, 'invalid phone number');

/** A human name part: trimmed, non-empty, bounded. */
export const personNameSchema = z
  .string()
  .trim()
  .min(1, 'name is required')
  .max(100, 'name is too long');

/** Signup collects the person's name and email; the password is set after email verification. */
export const signupSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
});

/** Exchanged with the setup token issued after email verification. */
export const setPasswordSchema = z.object({
  password: passwordSchema,
});

/** The signed token embedded in the click-through verification link. */
export const verifyEmailLinkSchema = z.object({
  token: z.string().min(1, 'token is required'),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'password is required'),
  remember: z.boolean().optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, 'code must be 6 digits'),
  password: passwordSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyOtpSchema = z.object({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, 'code must be 6 digits'),
});

export const resendOtpSchema = z.object({
  email: emailSchema,
});

export const stepUpVerifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'code must be 6 digits'),
});

export type StepUpVerifyInput = z.infer<typeof stepUpVerifySchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken is required').optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type SetPasswordInput = z.infer<typeof setPasswordSchema>;
export type VerifyEmailLinkInput = z.infer<typeof verifyEmailLinkSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
