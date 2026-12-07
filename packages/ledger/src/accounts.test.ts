import { describe, expect, it } from 'vitest';

import {
  destinationAccountCode,
  LedgerError,
  PROVIDER_BALANCE_ACCOUNT,
  PROVIDER_FEES_ACCOUNT,
  userBankAccountCode,
} from './index';

describe('ledger account codes', () => {
  it('uses the canonical provider account codes', () => {
    expect(PROVIDER_BALANCE_ACCOUNT).toBe('provider:balance');
    expect(PROVIDER_FEES_ACCOUNT).toBe('exp:provider_fees');
  });

  it('namespaces user bank memo accounts by user id', () => {
    expect(userBankAccountCode('user-1')).toBe('ext:user_bank:user-1');
  });

  it('namespaces destination memo accounts by destination id', () => {
    expect(destinationAccountCode('dest-1')).toBe('ext:dest:dest-1');
  });

  it('rejects empty identifiers', () => {
    expect(() => userBankAccountCode('')).toThrow(LedgerError);
    expect(() => destinationAccountCode('   ')).toThrow(LedgerError);
  });
});
