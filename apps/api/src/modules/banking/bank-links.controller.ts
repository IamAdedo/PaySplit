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
import { bankLinkCreateSchema } from '@paysplit/shared';
import type { BankLinkCreateInput } from '@paysplit/shared';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { BankLinksService } from './bank-links.service';

@Controller()
export class BankLinksController {
  constructor(@Inject(BankLinksService) private readonly bankLinks: BankLinksService) {}

  @Get('banks')
  async banks() {
    return { data: await this.bankLinks.listBanks() };
  }

  @Post('bank-links')
  @UseGuards(JwtAuthGuard)
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(bankLinkCreateSchema)) body: BankLinkCreateInput,
  ) {
    return { data: await this.bankLinks.createBankLink(user.sub, body) };
  }

  @Post('bank-links/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async confirm(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.bankLinks.confirmBankLink(user.sub, id) };
  }
}
