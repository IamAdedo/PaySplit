import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { walletCreateSchema, walletMoveSchema, walletUpdateSchema } from '@paysplit/shared';
import type { WalletCreateInput, WalletMoveInput, WalletUpdateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { WalletsService } from './wallets.service';

@Controller('wallets')
@UseGuards(JwtAuthGuard)
export class WalletsController {
  constructor(@Inject(WalletsService) private readonly wallets: WalletsService) {}

  @Post()
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(walletCreateSchema)) body: WalletCreateInput,
  ) {
    return { data: await this.wallets.create(user.sub, body) };
  }

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.wallets.list(user.sub) };
  }

  @Get(':id')
  async get(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.wallets.get(user.sub, id) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(walletUpdateSchema)) body: WalletUpdateInput,
  ) {
    return { data: await this.wallets.update(user.sub, id, body) };
  }

  @Post(':id/move-to-salary')
  @HttpCode(HttpStatus.OK)
  async moveToSalary(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(walletMoveSchema)) body: WalletMoveInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return { data: await this.wallets.moveToSalary(user.sub, id, body, idempotencyKey) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.wallets.remove(user.sub, id);
  }
}
