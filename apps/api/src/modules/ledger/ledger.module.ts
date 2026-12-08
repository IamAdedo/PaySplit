import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { LedgerController } from './ledger.controller';
import { LedgerExportService } from './ledger-export.service';

@Module({
  imports: [AuthModule],
  controllers: [LedgerController],
  providers: [LedgerExportService],
})
export class LedgerModule {}
