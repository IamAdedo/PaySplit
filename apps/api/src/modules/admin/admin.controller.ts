import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { adminLoginSchema, adminSalaryPayinSchema, killSwitchSchema } from '@paysplit/shared';
import type { AdminLoginInput, AdminSalaryPayinInput, KillSwitchInput } from '@paysplit/shared';

import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthRateLimitGuard } from '../../common/rate-limit.guard';
import { AdminGuard } from './admin.guard';
import type { AdminTokenPayload } from './admin.guard';
import { AdminService } from './admin.service';
import { KillSwitchService } from './kill-switch.service';

type AdminRequest = { admin?: AdminTokenPayload; ip?: string };

@Controller('admin')
export class AdminController {
  constructor(
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(KillSwitchService) private readonly killSwitch: KillSwitchService,
  ) {}

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async login(
    @Req() request: AdminRequest,
    @Body(new ZodValidationPipe(adminLoginSchema)) body: AdminLoginInput,
  ) {
    return { data: await this.admin.login(body, request.ip) };
  }

  @Get('users')
  @UseGuards(AdminGuard)
  async users() {
    return { data: await this.admin.listUsers() };
  }

  @Get('cycles')
  @UseGuards(AdminGuard)
  async cycles(@Query('status') status?: string) {
    return { data: await this.admin.listCycles(status) };
  }

  @Get('payouts')
  @UseGuards(AdminGuard)
  async payouts(@Query('status') status?: string) {
    return { data: await this.admin.listPayouts(status) };
  }

  @Post('payouts/:id/retry')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard)
  async retryPayout(@Req() request: AdminRequest, @Param('id') id: string) {
    return { data: await this.admin.retryPayout(request.admin?.sub ?? '', id) };
  }

  @Get('reconciliation')
  @UseGuards(AdminGuard)
  async reconciliation() {
    return { data: await this.admin.listReconciliation() };
  }

  @Post('reconciliation/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard)
  async resolve(@Req() request: AdminRequest, @Param('id') id: string) {
    return { data: await this.admin.resolveReconciliation(request.admin?.sub ?? '', id) };
  }

  @Post('cycles/:id/resume')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard)
  async resume(@Req() request: AdminRequest, @Param('id') id: string) {
    return { data: await this.admin.resumeCycle(request.admin?.sub ?? '', id) };
  }

  @Get('kill-switch')
  @UseGuards(AdminGuard)
  async killSwitchState() {
    return { data: await this.killSwitch.getState() };
  }

  @Post('kill-switch')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard)
  async setKillSwitch(
    @Req() request: AdminRequest,
    @Body(new ZodValidationPipe(killSwitchSchema)) body: KillSwitchInput,
  ) {
    return { data: await this.killSwitch.setEnabled(body.enabled, request.admin?.sub ?? '') };
  }

  @Post('salary-payins')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminGuard)
  async initiateSalaryPayin(
    @Req() request: AdminRequest,
    @Body(new ZodValidationPipe(adminSalaryPayinSchema)) body: AdminSalaryPayinInput,
  ) {
    return { data: await this.admin.initiateSalaryPayin(request.admin?.sub ?? '', body) };
  }

  @Get('salary-payins')
  @UseGuards(AdminGuard)
  async salaryPayins() {
    return { data: await this.admin.listSalaryPayins() };
  }
}
