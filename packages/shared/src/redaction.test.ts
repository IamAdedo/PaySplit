import { describe, expect, it } from 'vitest';

import { redactPII } from './index';

describe('redactPII', () => {
  it('masks emails, phones, identity numbers and account numbers', () => {
    expect(redactPII('Contact sola@example.test')).toBe('Contact [EMAIL]');
    expect(redactPII('Call 08031234567 now')).toBe('Call [PHONE] now');
    expect(redactPII('Call +2348031234567 now')).toBe('Call [PHONE] now');
    expect(redactPII('BVN 12345678901 verified')).toBe('BVN [ID] verified');
    expect(redactPII('Acct 0123456789 credit')).toBe('Acct [ACCOUNT] credit');
  });

  it('masks other long digit runs as generic numbers', () => {
    expect(redactPII('ref 12345678')).toBe('ref [NUMBER]');
    expect(redactPII('txn 12345 stays')).toBe('txn 12345 stays');
  });

  it('leaves ordinary text untouched', () => {
    expect(redactPII('SALARY PAYMENT FROM ACME CORP')).toBe('SALARY PAYMENT FROM ACME CORP');
  });
});
