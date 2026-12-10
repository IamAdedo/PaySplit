import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { kycLivenessSchema, kycVerifySchema } from '@paysplit/shared';
import type { KycLivenessInput, KycVerifyInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { KycService } from './kyc.service';

@Controller('kyc')
@UseGuards(JwtAuthGuard)
export class KycController {
  constructor(@Inject(KycService) private readonly kyc: KycService) {}

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verify(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(kycVerifySchema)) body: KycVerifyInput,
  ) {
    return { data: await this.kyc.startVerification(user.sub, body) };
  }

  @Post('liveness')
  @HttpCode(HttpStatus.OK)
  async liveness(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(kycLivenessSchema)) body: KycLivenessInput,
  ) {
    return { data: await this.kyc.completeLiveness(user.sub, body) };
  }

  @Get('status')
  async status(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.kyc.getStatus(user.sub) };
  }
}
