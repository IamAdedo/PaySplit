import { z } from 'zod';

/** Minimum password policy (PRD S1): at least 10 characters. */
export const passwordSchema = z
  .string()
  .min(10, 'password must be at least 10 characters')
  .max(128, 'password must be at most 128 characters');

export const emailSchema = z.email('invalid email');

export const phoneSchema = z.string().regex(/^\+?[0-9]{7,15}$/, 'invalid phone number');

export const signupSchema = z.object({
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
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
  refreshToken: z.string().min(1, 'refreshToken is required'),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
