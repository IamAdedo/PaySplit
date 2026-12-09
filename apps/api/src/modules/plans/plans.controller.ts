import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { planPreviewSchema, planUpsertSchema } from '@paysplit/shared';
import type { PlanPreviewInput, PlanUpsertInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { StepUpGuard } from '../../common/step-up.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PlansService } from './plans.service';

@Controller('plan')
@UseGuards(JwtAuthGuard)
export class PlansController {
  constructor(@Inject(PlansService) private readonly plans: PlansService) {}

  @Get()
  async get(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.plans.get(user.sub) };
  }

  @Put()
  @UseGuards(StepUpGuard)
  async upsert(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(planUpsertSchema)) body: PlanUpsertInput,
  ) {
    return { data: await this.plans.upsert(user.sub, body) };
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  async preview(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(planPreviewSchema)) body: PlanPreviewInput,
  ) {
    return { data: await this.plans.preview(user.sub, body) };
  }

  @Post('activate')
  @HttpCode(HttpStatus.OK)
  async activate(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.plans.activate(user.sub) };
  }

  @Post('pause')
  @HttpCode(HttpStatus.OK)
  async pause(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.plans.pause(user.sub) };
  }
}
