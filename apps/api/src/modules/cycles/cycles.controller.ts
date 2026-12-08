import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { runNowSchema } from '@paysplit/shared';
import type { RunNowInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CyclesService } from './cycles.service';

@Controller('cycles')
@UseGuards(JwtAuthGuard)
export class CyclesController {
  constructor(@Inject(CyclesService) private readonly cycles: CyclesService) {}

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.cycles.list(user.sub) };
  }

  @Get(':id')
  async get(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.cycles.get(user.sub, id) };
  }

  @Post('run-now')
  @HttpCode(HttpStatus.OK)
  async runNow(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(runNowSchema)) body: RunNowInput,
  ) {
    return { data: await this.cycles.runNow(user.sub, body) };
  }

  @Post('skip')
  @HttpCode(HttpStatus.OK)
  async skip(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.cycles.skip(user.sub) };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.cycles.cancel(user.sub, id) };
  }
}
