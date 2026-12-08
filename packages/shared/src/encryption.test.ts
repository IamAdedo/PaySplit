import { describe, expect, it } from 'vitest';

import { FieldEncryption } from './index';

describe('FieldEncryption', () => {
  const encryption = new FieldEncryption('unit-test-encryption-key');

  it('round-trips plaintext', () => {
    const payload = encryption.encrypt('0123456789');
    expect(payload).not.toContain('0123456789');
    expect(payload.startsWith('v1:')).toBe(true);
    expect(encryption.decrypt(payload)).toBe('0123456789');
  });

  it('produces a different ciphertext for the same plaintext', () => {
    expect(encryption.encrypt('same')).not.toBe(encryption.encrypt('same'));
  });

  it('rejects tampered or malformed payloads', () => {
    const payload = encryption.encrypt('secret');
    const tampered = `${payload.slice(0, -2)}xx`;
    expect(() => encryption.decrypt(tampered)).toThrow();
    expect(() => encryption.decrypt('not-a-payload')).toThrow(/invalid encrypted payload/);
    expect(() => encryption.decrypt('v2:a:b:c')).toThrow(/invalid encrypted payload/);
  });

  it('cannot decrypt with another key', () => {
    const other = new FieldEncryption('another-key');
    expect(() => other.decrypt(encryption.encrypt('secret'))).toThrow();
  });

  it('requires a non-empty secret', () => {
    expect(() => new FieldEncryption('')).toThrow(/secret/);
  });

  it('decrypts with a rotated keyring and always encrypts with the current key', () => {
    const oldKey = new FieldEncryption('old-secret');
    const legacyPayload = oldKey.encrypt('rotate-me');

    const rotated = new FieldEncryption('new-secret', ['old-secret', '']);
    expect(rotated.decrypt(legacyPayload)).toBe('rotate-me');

    const freshPayload = rotated.encrypt('fresh');
    expect(() => oldKey.decrypt(freshPayload)).toThrow();

    const withoutOldKey = new FieldEncryption('new-secret');
    expect(() => withoutOldKey.decrypt(legacyPayload)).toThrow(/unable to decrypt/);
  });
});
