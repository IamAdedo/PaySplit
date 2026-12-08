import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BankLinksController } from './bank-links.controller';
import { BankLinksService } from './bank-links.service';

@Module({
  imports: [AuthModule],
  controllers: [BankLinksController],
  providers: [BankLinksService],
  exports: [BankLinksService],
})
export class BankingModule {}
