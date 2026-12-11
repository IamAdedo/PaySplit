import { Module } from '@nestjs/common';

import { CommonModule } from './common/common.module';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { AdminModule } from './modules/admin/admin.module';
import { BankingModule } from './modules/banking/banking.module';
import { BeneficiariesModule } from './modules/beneficiaries/beneficiaries.module';
import { CyclesModule } from './modules/cycles/cycles.module';
import { DestinationsModule } from './modules/destinations/destinations.module';
import { IncomeModule } from './modules/income/income.module';
import { KycModule } from './modules/kyc/kyc.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { MandatesModule } from './modules/mandates/mandates.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PlansModule } from './modules/plans/plans.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { SalaryModule } from './modules/salary/salary.module';
import { SettingsModule } from './modules/settings/settings.module';
import { SplitModule } from './modules/split/split.module';
import { SplitRulesModule } from './modules/split-rules/split-rules.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { WalletsModule } from './modules/wallets/wallets.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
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
    DestinationsModule,
    PlansModule,
    CyclesModule,
    NotificationsModule,
    LedgerModule,
    AdminModule,
    IncomeModule,
    SalaryModule,
    WalletsModule,
    BeneficiariesModule,
    SplitRulesModule,
    SplitModule,
    TransactionsModule,
    SettingsModule,
    WebhooksModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
