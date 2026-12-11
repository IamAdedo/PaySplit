import { Body, Controller, Get, Inject, Patch, UseGuards } from '@nestjs/common';
import { settingsUpdateSchema } from '@paysplit/shared';
import type { SettingsUpdateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { SettingsService } from './settings.service';

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}

  @Get()
  async get(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.settings.get(user.sub) };
  }

  @Patch()
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(settingsUpdateSchema)) body: SettingsUpdateInput,
  ) {
    return { data: await this.settings.update(user.sub, body) };
  }
}
