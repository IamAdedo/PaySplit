import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { mandateCreateSchema } from '@paysplit/shared';
import type { MandateCreateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { MandatesService } from './mandates.service';

@Controller('mandates')
@UseGuards(JwtAuthGuard)
export class MandatesController {
  constructor(@Inject(MandatesService) private readonly mandates: MandatesService) {}

  @Post()
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(mandateCreateSchema)) body: MandateCreateInput,
  ) {
    return { data: await this.mandates.createMandate(user.sub, body.address) };
  }

  @Get('current')
  async current(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.mandates.currentMandate(user.sub) };
  }

  @Delete('current')
  @HttpCode(HttpStatus.OK)
  async revoke(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.mandates.revokeMandate(user.sub) };
  }
}
