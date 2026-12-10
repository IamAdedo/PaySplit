import { Controller, Get, HttpCode, HttpStatus, Inject, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { SalaryAccountService } from './salary-account.service';

@Controller('salary-account')
@UseGuards(JwtAuthGuard)
export class SalaryAccountController {
  constructor(@Inject(SalaryAccountService) private readonly salaryAccount: SalaryAccountService) {}

  @Get()
  async get(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.salaryAccount.get(user.sub) };
  }

  @Post('provision')
  @HttpCode(HttpStatus.OK)
  async provision(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.salaryAccount.provision(user.sub) };
  }
}
