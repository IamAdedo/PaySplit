import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const IV_BYTES = 12;

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

/**
 * Application-level field encryption for sensitive columns (`*_enc`) using
 * AES-256-GCM. The caller supplies the secret(s) (from the secrets manager);
 * this module performs no I/O. Format: `v1:<iv>:<tag>:<ciphertext>`.
 *
 * Rotation: construct with the new secret first and the previous secrets after
 * it. New ciphertexts always use the current secret, while old ciphertexts are
 * still decryptable until the rotation completes (see the key-rotation
 * runbook).
 */
export class FieldEncryption {
  private readonly currentKey: Buffer;
  private readonly previousKeys: Buffer[];

  constructor(secret: string, previousSecrets: string[] = []) {
    if (!secret) {
      throw new Error('FieldEncryption requires a non-empty secret');
    }
    this.currentKey = deriveKey(secret);
    this.previousKeys = previousSecrets.filter(Boolean).map(deriveKey);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.currentKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      VERSION,
      iv.toString('base64'),
      tag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  }

  decrypt(payload: string): string {
    const [version, iv, tag, data] = payload.split(':');
    if (version !== VERSION || !iv || !tag || !data) {
      throw new Error('invalid encrypted payload');
    }
    for (const key of [this.currentKey, ...this.previousKeys]) {
      try {
        const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64'));
        decipher.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([
          decipher.update(Buffer.from(data, 'base64')),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        // Try the next key in the ring.
      }
    }
    throw new Error('unable to decrypt payload with the configured keys');
  }
}
