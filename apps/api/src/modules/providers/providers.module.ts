import { Global, Module } from '@nestjs/common';
import {
  DOJAH_SANDBOX_URL,
  DojahVerificationProvider,
  HttpBankDataProvider,
  HttpEmailProvider,
  HttpKycProvider,
  HttpPaymentProvider,
  HttpSmsProvider,
  HttpVerificationProvider,
  SmtpEmailProvider,
} from '@paysplit/providers';
import type {
  BankDataProvider,
  EmailProvider,
  KycProvider,
  LivenessCapableVerificationProvider,
  PaymentProvider,
  SmsProvider,
} from '@paysplit/providers';

export const KYC_PROVIDER = Symbol('KYC_PROVIDER');
export const VERIFICATION_PROVIDER = Symbol('VERIFICATION_PROVIDER');
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
export const BANK_DATA_PROVIDER = Symbol('BANK_DATA_PROVIDER');
export const SMS_PROVIDER = Symbol('SMS_PROVIDER');
export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

function fakeProviderUrl(): string {
  return process.env.FAKE_PROVIDER_URL ?? 'http://localhost:4010';
}

/**
 * Constructs the external-provider adapters for the configured
 * `PROVIDER_MODE`. In fake mode they point at `apps/fake-provider`.
 */
@Global()
@Module({
  providers: [
    {
      provide: KYC_PROVIDER,
      useFactory: (): KycProvider => new HttpKycProvider({ baseUrl: fakeProviderUrl() }),
    },
    {
      provide: VERIFICATION_PROVIDER,
      useFactory: (): LivenessCapableVerificationProvider => {
        if ((process.env.PROVIDER_MODE ?? 'fake') === 'fake') {
          return new HttpVerificationProvider({ baseUrl: fakeProviderUrl() });
        }
        // Real mode talks to Dojah (sandbox unless DOJAH_BASE_URL says otherwise).
        return new DojahVerificationProvider({
          baseUrl: process.env.DOJAH_BASE_URL ?? DOJAH_SANDBOX_URL,
          appId: process.env.DOJAH_APP_ID ?? '',
          secretKey: process.env.DOJAH_SECRET_KEY,
          webhookSecret: process.env.DOJAH_WEBHOOK_SECRET,
        });
      },
    },
    {
      provide: PAYMENT_PROVIDER,
      useFactory: (): PaymentProvider => new HttpPaymentProvider({ baseUrl: fakeProviderUrl() }),
    },
    {
      provide: BANK_DATA_PROVIDER,
      useFactory: (): BankDataProvider => new HttpBankDataProvider({ baseUrl: fakeProviderUrl() }),
    },
    {
      provide: SMS_PROVIDER,
      useFactory: (): SmsProvider => new HttpSmsProvider({ baseUrl: fakeProviderUrl() }),
    },
    {
      provide: EMAIL_PROVIDER,
      useFactory: (): EmailProvider => {
        if ((process.env.PROVIDER_MODE ?? 'fake') === 'fake') {
          return new HttpEmailProvider({ baseUrl: fakeProviderUrl() });
        }
        return new SmtpEmailProvider({
          from: process.env.EMAIL_FROM ?? 'no-reply@paysplit.test',
          replyTo: process.env.EMAIL_REPLY_TO,
          host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
          port: Number(process.env.SMTP_PORT ?? 465),
          secure: (process.env.SMTP_SECURE ?? 'true') === 'true',
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        });
      },
    },
  ],
  exports: [
    KYC_PROVIDER,
    VERIFICATION_PROVIDER,
    PAYMENT_PROVIDER,
    BANK_DATA_PROVIDER,
    SMS_PROVIDER,
    EMAIL_PROVIDER,
  ],
})
export class ProvidersModule {}
