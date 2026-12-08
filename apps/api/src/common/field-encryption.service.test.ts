import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FieldEncryptionService } from './field-encryption.service';

describe('FieldEncryptionService', () => {
  let previousKey: string | undefined;

  beforeEach(() => {
    previousKey = process.env.FIELD_ENCRYPTION_KEY;
    process.env.FIELD_ENCRYPTION_KEY = 'unit-test-encryption-key';
  });

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.FIELD_ENCRYPTION_KEY;
    } else {
      process.env.FIELD_ENCRYPTION_KEY = previousKey;
    }
  });

  it('round-trips plaintext', () => {
    const service = new FieldEncryptionService();
    const payload = service.encrypt('0123456789');
    expect(payload).not.toContain('0123456789');
    expect(payload.startsWith('v1:')).toBe(true);
    expect(service.decrypt(payload)).toBe('0123456789');
  });

  it('produces a different ciphertext for the same plaintext', () => {
    const service = new FieldEncryptionService();
    expect(service.encrypt('same')).not.toBe(service.encrypt('same'));
  });

  it('rejects tampered or malformed payloads', () => {
    const service = new FieldEncryptionService();
    const payload = service.encrypt('secret');
    const tampered = `${payload.slice(0, -2)}xx`;
    expect(() => service.decrypt(tampered)).toThrow();
    expect(() => service.decrypt('not-a-payload')).toThrow(/invalid encrypted payload/);
    expect(() => service.decrypt('v2:a:b:c')).toThrow(/invalid encrypted payload/);
  });

  it('requires FIELD_ENCRYPTION_KEY', () => {
    delete process.env.FIELD_ENCRYPTION_KEY;
    expect(() => new FieldEncryptionService()).toThrow(/FIELD_ENCRYPTION_KEY/);
  });
});
