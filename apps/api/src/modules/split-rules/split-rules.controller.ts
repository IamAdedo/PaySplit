import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { splitRuleCreateSchema, splitRuleUpdateSchema } from '@paysplit/shared';
import type { SplitRuleCreateInput, SplitRuleUpdateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { StepUpGuard } from '../../common/step-up.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { SplitRulesService } from './split-rules.service';

@Controller('split-rules')
@UseGuards(JwtAuthGuard)
export class SplitRulesController {
  constructor(@Inject(SplitRulesService) private readonly splitRules: SplitRulesService) {}

  @Post()
  @UseGuards(StepUpGuard)
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(splitRuleCreateSchema)) body: SplitRuleCreateInput,
  ) {
    return { data: await this.splitRules.create(user.sub, body) };
  }

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload, @Query('status') status?: string) {
    return { data: await this.splitRules.list(user.sub, status) };
  }

  @Get(':id')
  async get(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.splitRules.get(user.sub, id) };
  }

  @Patch(':id')
  @UseGuards(StepUpGuard)
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(splitRuleUpdateSchema)) body: SplitRuleUpdateInput,
  ) {
    return { data: await this.splitRules.update(user.sub, id, body) };
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StepUpGuard)
  async activate(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.splitRules.activate(user.sub, id) };
  }

  @Post(':id/pause')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StepUpGuard)
  async pause(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.splitRules.pause(user.sub, id) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(StepUpGuard)
  async remove(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.splitRules.remove(user.sub, id);
  }
}
