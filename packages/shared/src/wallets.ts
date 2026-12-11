import { z } from 'zod';

export const WALLET_CATEGORIES = [
  'savings',
  'emergency',
  'rent',
  'bills',
  'education',
  'travel',
  'investment',
  'other',
] as const;

export const BENEFICIARY_CATEGORIES = [
  'family',
  'personal',
  'rent',
  'utilities',
  'education',
  'bills',
  'other',
] as const;

export const walletCreateSchema = z.object({
  name: z.string().min(1).max(50),
  category: z.enum(WALLET_CATEGORIES),
  targetKobo: z.number().int().positive().optional(),
  description: z.string().max(200).optional(),
});

export const walletUpdateSchema = walletCreateSchema.partial();

export const walletMoveSchema = z.object({
  amountKobo: z.number().int().positive(),
});

export type WalletMoveInput = z.infer<typeof walletMoveSchema>;

export type WalletCreateInput = z.infer<typeof walletCreateSchema>;
export type WalletUpdateInput = z.infer<typeof walletUpdateSchema>;

export const beneficiaryCreateSchema = z.object({
  name: z.string().min(1).max(50),
  category: z.enum(BENEFICIARY_CATEGORIES),
  bankCode: z.string().regex(/^\d{3}$/, 'bankCode must be 3 digits'),
  accountNumber: z.string().regex(/^\d{10}$/, 'accountNumber must be 10 digits'),
  narration: z.string().max(100).optional(),
});

export const beneficiaryUpdateSchema = beneficiaryCreateSchema.partial();

export type BeneficiaryCreateInput = z.infer<typeof beneficiaryCreateSchema>;
export type BeneficiaryUpdateInput = z.infer<typeof beneficiaryUpdateSchema>;

export const SPLIT_RULE_KINDS = ['fixed', 'percent'] as const;

export const splitRuleCreateSchema = z.object({
  name: z.string().min(1).max(50),
  destinationType: z.enum(['wallet', 'beneficiary']),
  destinationId: z.uuid('invalid destination id'),
  kind: z.enum(SPLIT_RULE_KINDS),
  /** Kobo for fixed rules, basis points for percentage rules. */
  value: z.number().int().positive(),
  priority: z.number().int().min(1).max(10),
});

export const splitRuleUpdateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  kind: z.enum(SPLIT_RULE_KINDS).optional(),
  value: z.number().int().positive().optional(),
  priority: z.number().int().min(1).max(10).optional(),
});

export type SplitRuleCreateInput = z.infer<typeof splitRuleCreateSchema>;
export type SplitRuleUpdateInput = z.infer<typeof splitRuleUpdateSchema>;
