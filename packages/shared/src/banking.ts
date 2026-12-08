import { z } from 'zod';

export const bankLinkCreateSchema = z.object({
  bankCode: z.string().regex(/^\d{3}$/, 'bankCode must be 3 digits'),
  accountNumber: z.string().regex(/^\d{10}$/, 'accountNumber must be 10 digits'),
});

export type BankLinkCreateInput = z.infer<typeof bankLinkCreateSchema>;

export const addressSchema = z.object({
  line1: z.string().min(1),
  city: z.string().min(1),
  state: z.string().min(1),
  country: z.string().min(2),
});

export type AddressInput = z.infer<typeof addressSchema>;

export const mandateCreateSchema = z.object({
  address: addressSchema,
});

export type MandateCreateInput = z.infer<typeof mandateCreateSchema>;
