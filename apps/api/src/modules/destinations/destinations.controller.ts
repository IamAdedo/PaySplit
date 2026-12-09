import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { destinationCreateSchema } from '@paysplit/shared';
import type { DestinationCreateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { StepUpGuard } from '../../common/step-up.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { DestinationsService } from './destinations.service';

@Controller('destinations')
@UseGuards(JwtAuthGuard)
export class DestinationsController {
  constructor(@Inject(DestinationsService) private readonly destinations: DestinationsService) {}

  @Post()
  @UseGuards(StepUpGuard)
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(destinationCreateSchema)) body: DestinationCreateInput,
  ) {
    return { data: await this.destinations.create(user.sub, body) };
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirm(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.destinations.confirm(user.sub, id) };
  }

  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return { data: await this.destinations.list(user.sub) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(StepUpGuard)
  async remove(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<void> {
    await this.destinations.remove(user.sub, id);
  }
}
