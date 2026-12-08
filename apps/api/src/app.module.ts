import { Module } from '@nestjs/common';

import { CommonModule } from './common/common.module';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { BankingModule } from './modules/banking/banking.module';
import { KycModule } from './modules/kyc/kyc.module';
import { MandatesModule } from './modules/mandates/mandates.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { PrismaModule } from './prisma.module';

@Module({
  imports: [
    CommonModule,
    PrismaModule,
    ProvidersModule,
    AuthModule,
    KycModule,
    BankingModule,
    MandatesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
