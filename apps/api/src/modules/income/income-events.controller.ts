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
  UseGuards,
} from '@nestjs/common';
import { incomeEventConfirmSchema } from '@paysplit/shared';
import type { IncomeEventConfirmInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { IncomeEventsService } from './income-events.service';

@Controller('income-events')
@UseGuards(JwtAuthGuard)
export class IncomeEventsController {
  constructor(@Inject(IncomeEventsService) private readonly incomeEvents: IncomeEventsService) {}

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload, @Query('status') status?: string) {
    return { data: await this.incomeEvents.list(user.sub, status) };
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirm(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(incomeEventConfirmSchema)) body: IncomeEventConfirmInput,
  ) {
    return { data: await this.incomeEvents.confirm(user.sub, id, body) };
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async reject(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.incomeEvents.reject(user.sub, id) };
  }
}
