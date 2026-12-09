import { describe, expect, it } from 'vitest';

import {
  normalizeTransferStatus,
  normalizeVerificationStatus,
  RegionRouter,
  UnsupportedRegionError,
} from './index';
import type { RegionAdapters } from './index';

describe('normalizeVerificationStatus', () => {
  it.each([
    ['approved', 'approved'],
    ['verified', 'approved'],
    ['success', 'approved'],
    ['rejected', 'rejected'],
    ['failed', 'rejected'],
    ['declined', 'rejected'],
    ['in_review', 'in_review'],
    ['pending_review', 'in_review'],
    ['processing', 'in_review'],
    ['pending', 'pending'],
    ['something-else', 'pending'],
    ['  APPROVED  ', 'approved'],
  ])('maps %s to %s', (raw, expected) => {
    expect(normalizeVerificationStatus(raw)).toBe(expected);
  });
});

describe('normalizeTransferStatus', () => {
  it.each([
    ['success', 'success'],
    ['successful', 'success'],
    ['completed', 'success'],
    ['failed', 'failed'],
    ['reversed', 'failed'],
    ['declined', 'failed'],
    ['retrying', 'retrying'],
    ['retry', 'retrying'],
    ['pending', 'pending'],
    ['unknown', 'pending'],
  ])('maps %s to %s', (raw, expected) => {
    expect(normalizeTransferStatus(raw)).toBe(expected);
  });
});

describe('RegionRouter', () => {
  const adapters = {
    verification: {
      startKyc: async () => ({ reference: 'r', status: 'pending' as const }),
      getStatus: async () => ({ reference: 'r', status: 'pending' as const }),
      handleWebhook: async () => ({ reference: 'r', status: 'pending' as const }),
    },
    payments: {} as RegionAdapters['payments'],
  };

  it('registers and selects adapters by country, case-insensitively', () => {
    const router = new RegionRouter().register('NG', adapters);
    expect(router.select({ country: 'NG' })).toBe(adapters);
    expect(router.select({ country: 'ng' })).toBe(adapters);
  });

  it('rejects unregistered regions', () => {
    const router = new RegionRouter().register('NG', adapters);
    expect(() => router.select({ country: 'GH' })).toThrow(UnsupportedRegionError);
    expect(() => router.select({ country: 'GH' })).toThrow(/unsupported region: GH/);
  });
});
