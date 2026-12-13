import { argon2id, hash } from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { FieldEncryption, generateTotpSecret, totpCode } from '@paysplit/shared';

// Load apps/api/.env when present, otherwise the repo-root .env.
for (const path of ['.env', '../../.env']) {
  try {
    process.loadEnvFile(path);
    break;
  } catch {
    // Try the next location.
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}
const encryptionSecret = process.env.FIELD_ENCRYPTION_KEY;
if (!encryptionSecret) {
  throw new Error('FIELD_ENCRYPTION_KEY is required (it must match the API runtime key)');
}

const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
if (!email) {
  throw new Error('ADMIN_EMAIL is required');
}
if (password.length < 12) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const encryption = new FieldEncryption(encryptionSecret);

async function main(): Promise<void> {
  const totpSecret = generateTotpSecret();
  const passwordHash = await hash(password, { type: argon2id });
  const mfaSecretEnc = encryption.encrypt(totpSecret);

  await prisma.adminUser.upsert({
    where: { email },
    update: { role: 'admin', passwordHash, mfaSecretEnc },
    create: { email, role: 'admin', passwordHash, mfaSecretEnc },
  });

  const otpauth = `otpauth://totp/PaySplit:${encodeURIComponent(email)}?secret=${totpSecret}&issuer=PaySplit`;
  console.log(
    [
      `Admin ready: ${email}`,
      `  TOTP secret: ${totpSecret}`,
      `  Add to an authenticator: ${otpauth}`,
      `  Current 6-digit code: ${totpCode(totpSecret, Date.now())}`,
    ].join('\n'),
  );
}

main().finally(() => prisma.$disconnect());
