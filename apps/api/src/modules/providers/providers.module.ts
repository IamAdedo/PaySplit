import { Global, Module } from '@nestjs/common';
import { HttpKycProvider } from '@paysplit/providers';
import type { KycProvider } from '@paysplit/providers';

export const KYC_PROVIDER = Symbol('KYC_PROVIDER');

/**
 * Constructs the external-provider adapters for the configured
 * `PROVIDER_MODE`. In fake mode they point at `apps/fake-provider`.
 */
@Global()
@Module({
  providers: [
    {
      provide: KYC_PROVIDER,
      useFactory: (): KycProvider =>
        new HttpKycProvider({
          baseUrl: process.env.FAKE_PROVIDER_URL ?? 'http://localhost:4010',
        }),
    },
  ],
  exports: [KYC_PROVIDER],
})
export class ProvidersModule {}
