import { Global, Module } from '@nestjs/common';
import { HttpKycProvider, HttpPaymentProvider } from '@paysplit/providers';
import type { KycProvider, PaymentProvider } from '@paysplit/providers';

export const KYC_PROVIDER = Symbol('KYC_PROVIDER');
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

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
      provide: PAYMENT_PROVIDER,
      useFactory: (): PaymentProvider => new HttpPaymentProvider({ baseUrl: fakeProviderUrl() }),
    },
  ],
  exports: [KYC_PROVIDER, PAYMENT_PROVIDER],
})
export class ProvidersModule {}
