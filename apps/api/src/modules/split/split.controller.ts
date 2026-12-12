import { Controller, Headers, HttpCode, HttpStatus, Inject, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { SplitService } from './split.service';

@Controller('split')
@UseGuards(JwtAuthGuard)
export class SplitController {
  constructor(@Inject(SplitService) private readonly split: SplitService) {}

  @Post('run-now/preview')
  @HttpCode(HttpStatus.OK)
  async preview(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.split.previewRunNow(user.sub) };
  }

  @Post('run-now')
  @HttpCode(HttpStatus.OK)
  async runNow(
    @CurrentUser() user: AccessTokenPayload,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return { data: await this.split.requestRunNow(user.sub, idempotencyKey) };
  }
}
