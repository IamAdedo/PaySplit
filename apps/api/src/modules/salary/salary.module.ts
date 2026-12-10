import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { SalaryAccountController } from './salary-account.controller';
import { SalaryAccountService } from './salary-account.service';

@Module({
  imports: [AuthModule],
  controllers: [SalaryAccountController],
  providers: [SalaryAccountService],
  exports: [SalaryAccountService],
})
export class SalaryModule {}
