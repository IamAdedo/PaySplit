import { createHmac } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { FieldEncryption, generateTotpSecret, totpCode } from '@paysplit/shared';
import { Algorithm, hash } from '@node-rs/argon2';

try {
  process.loadEnvFile();
} catch {
  // Rely on the process environment.
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}
const encryptionSecret = process.env.FIELD_ENCRYPTION_KEY ?? 'demo-field-key-change-me';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const encryption = new FieldEncryption(encryptionSecret);

const DEMO_USER = {
  email: 'demo@paysplit.test',
  phone: '+2348012340000',
  password: 'Demo-password-123',
};
const DEMO_ADMIN = { email: 'admin@paysplit.test', password: 'Admin-password-123' };

function hashAccountNumber(accountNumber: string): string {
  return createHmac('sha256', encryptionSecret).update(accountNumber).digest('hex');
}

async function main(): Promise<void> {
  const totpSecret = generateTotpSecret();
  await prisma.adminUser.upsert({
    where: { email: DEMO_ADMIN.email },
    update: {
      role: 'admin',
      passwordHash: await hash(DEMO_ADMIN.password, { algorithm: Algorithm.Argon2id }),
      mfaSecretEnc: encryption.encrypt(totpSecret),
    },
    create: {
      email: DEMO_ADMIN.email,
      role: 'admin',
      passwordHash: await hash(DEMO_ADMIN.password, { algorithm: Algorithm.Argon2id }),
      mfaSecretEnc: encryption.encrypt(totpSecret),
    },
  });

  const user = await prisma.user.upsert({
    where: { email: DEMO_USER.email },
    update: { status: 'active', kycStatus: 'verified', legalName: 'SALARIED SOLA' },
    create: {
      email: DEMO_USER.email,
      phone: DEMO_USER.phone,
      passwordHash: await hash(DEMO_USER.password, { algorithm: Algorithm.Argon2id }),
      status: 'active',
      kycStatus: 'verified',
      legalName: 'SALARIED SOLA',
    },
  });

  await prisma.bankLink.updateMany({
    where: { userId: user.id, status: 'active' },
    data: { status: 'inactive' },
  });
  const bankLink = await prisma.bankLink.create({
    data: {
      userId: user.id,
      bankCode: '058',
      accountNumberEnc: encryption.encrypt('0123456789'),
      accountName: 'SALARIED SOLA',
      providerCustomerRef: 'acc_demo',
      status: 'active',
    },
  });

  await prisma.mandate.updateMany({
    where: { bankLink: { userId: user.id }, status: { not: 'revoked' } },
    data: { status: 'revoked' },
  });
  await prisma.mandate.create({
    data: {
      bankLinkId: bankLink.id,
      provider: 'paystack',
      authorizationCodeEnc: encryption.encrypt('mdt_demo_authorization'),
      authEmail: user.email,
      status: 'active',
      authorizedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      firstDebitAfter: new Date(Date.now() - 60 * 60 * 1000),
    },
  });

  const destinationSpecs = [
    { label: 'Mother', kind: 'person', bankCode: '058', accountNumber: '1111111111' },
    { label: 'Brother', kind: 'person', bankCode: '058', accountNumber: '2222222222' },
    { label: 'Savings', kind: 'savings', bankCode: '044', accountNumber: '3333333333' },
    { label: 'Destination A', kind: 'person', bankCode: '044', accountNumber: '4444444444' },
  ];
  const destinations = [];
  for (const spec of destinationSpecs) {
    const accountNumberHash = hashAccountNumber(spec.accountNumber);
    destinations.push(
      await prisma.destination.upsert({
        where: {
          userId_bankCode_accountNumberHash: {
            userId: user.id,
            bankCode: spec.bankCode,
            accountNumberHash,
          },
        },
        update: { label: spec.label, confirmedAt: new Date() },
        create: {
          userId: user.id,
          kind: spec.kind,
          label: spec.label,
          bankCode: spec.bankCode,
          accountNumberEnc: encryption.encrypt(spec.accountNumber),
          accountNumberHash,
          accountName: `DEMO ${spec.label.toUpperCase()}`,
          confirmedAt: new Date(),
        },
      }),
    );
  }
  const [mother, brother, savings, destinationA] = destinations;

  const existingPlan = await prisma.plan.findFirst({
    where: { userId: user.id, status: 'active' },
  });
  if (!existingPlan) {
    await prisma.plan.create({
      data: {
        userId: user.id,
        version: 1,
        status: 'active',
        paydayDay: 1,
        windowDays: 7,
        expectedKobo: 60_000_000n,
        keepMinimumKobo: 0n,
        cancelWindowMinutes: 0,
        rules: {
          create: [
            {
              destinationId: mother.id,
              kind: 'fixed',
              value: 10_000_000n,
              priority: 1,
              onShortfall: 'reduce',
            },
            {
              destinationId: brother.id,
              kind: 'fixed',
              value: 5_000_000n,
              priority: 2,
              onShortfall: 'reduce',
            },
            {
              destinationId: destinationA.id,
              kind: 'percent',
              value: 1000,
              priority: 3,
              onShortfall: 'reduce',
            },
            {
              destinationId: savings.id,
              kind: 'fixed',
              value: 20_000_000n,
              priority: 4,
              onShortfall: 'reduce',
            },
          ],
        },
      },
    });
  }

  console.log(
    [
      'Demo data ready.',
      `  User:  ${DEMO_USER.email} / ${DEMO_USER.password}`,
      `  Admin: ${DEMO_ADMIN.email} / ${DEMO_ADMIN.password}`,
      `  Admin TOTP secret: ${totpSecret}`,
      `  Admin TOTP code now: ${totpCode(totpSecret, Date.now())}`,
    ].join('\n'),
  );
}

main().finally(() => prisma.$disconnect());
