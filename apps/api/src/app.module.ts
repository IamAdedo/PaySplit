import { Module } from '@nestjs/common';

import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { KycModule } from './modules/kyc/kyc.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { PrismaModule } from './prisma.module';

@Module({
  imports: [PrismaModule, ProvidersModule, AuthModule, KycModule],
  controllers: [HealthController],
})
export class AppModule {}
