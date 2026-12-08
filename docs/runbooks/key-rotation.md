# Runbook: Field Encryption Key Rotation

Scope: `FIELD_ENCRYPTION_KEY` (AES-256-GCM field encryption for `*_enc`
columns) used by `apps/api` and `apps/worker`.

## How the keys work

- `FIELD_ENCRYPTION_KEY` is the **current** key: every new ciphertext uses it.
- `FIELD_ENCRYPTION_PREVIOUS_KEYS` is a comma-separated list of **retired** keys
  kept only for decryption.
- Ciphertext is `v1:<iv>:<tag>:<data>`. Decryption tries the current key first,
  then each previous key, so rotation never breaks reads.

## Rotation procedure

1. Generate a new 32+ byte random secret in the secrets manager.
2. Deploy configuration:
   - `FIELD_ENCRYPTION_KEY=<new secret>`
   - `FIELD_ENCRYPTION_PREVIOUS_KEYS=<old secret>` (append any older keys still
     present in the list, comma-separated)
3. Restart `apps/api` and `apps/worker`. New writes immediately use the new key;
   old rows still decrypt.
4. Re-encrypt existing rows (a maintenance job rewrites each `*_enc` value by
   decrypting and re-encrypting it). Until that job ships, run the same
   procedure manually per table in a transaction.
5. Verify no row fails to decrypt when `FIELD_ENCRYPTION_PREVIOUS_KEYS` is
   empty in a staging environment with a copy of production data.
6. Remove the old key from `FIELD_ENCRYPTION_PREVIOUS_KEYS` and redeploy.

## Rollback

Swap the two values back (`FIELD_ENCRYPTION_KEY=<old>`,
`FIELD_ENCRYPTION_PREVIOUS_KEYS=<new>`) and redeploy. Both keys remain valid, so
no data is lost.

## Never

- Never delete an old key while any ciphertext might still be encrypted with it.
- Never commit keys to the repository or log them.
- Never rotate `FIELD_ENCRYPTION_KEY` without also keeping it for the
  `account_number_hash`/BVN/NIN HMACs consistent (they derive from the same
  secret; rotating changes future hashes for new rows only, and lookups of old
  rows would fail - coordinate with a re-hash migration first).
