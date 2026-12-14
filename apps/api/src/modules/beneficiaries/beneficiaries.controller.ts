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
  UseGuards,
} from '@nestjs/common';
import { beneficiaryCreateSchema, beneficiaryUpdateSchema } from '@paysplit/shared';
import type { BeneficiaryCreateInput, BeneficiaryUpdateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { StepUpGuard } from '../../common/step-up.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { BeneficiariesService } from './beneficiaries.service';

@Controller('beneficiaries')
@UseGuards(JwtAuthGuard)
export class BeneficiariesController {
  constructor(@Inject(BeneficiariesService) private readonly beneficiaries: BeneficiariesService) {}

  @Post()
  @UseGuards(StepUpGuard)
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(beneficiaryCreateSchema)) body: BeneficiaryCreateInput,
  ) {
    return { data: await this.beneficiaries.create(user.sub, body) };
  }

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.beneficiaries.list(user.sub) };
  }

  @Get(':id')
  async get(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.beneficiaries.get(user.sub, id) };
  }

  @Patch(':id')
  @UseGuards(StepUpGuard)
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(beneficiaryUpdateSchema)) body: BeneficiaryUpdateInput,
  ) {
    return { data: await this.beneficiaries.update(user.sub, id, body) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(StepUpGuard)
  async remove(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.beneficiaries.remove(user.sub, id);
  }
}
