import { Controller, Get, Header, Inject, Param, Query, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { TransactionsService } from './transactions.service';
import type { TransactionType } from './transactions.service';

@Controller('transactions')
@UseGuards(JwtAuthGuard)
export class TransactionsController {
  constructor(@Inject(TransactionsService) private readonly transactions: TransactionsService) {}

  @Get()
  async list(
    @CurrentUser() user: AccessTokenPayload,
    @Query()
    query: {
      type?: TransactionType;
      from?: string;
      to?: string;
      cursor?: string;
      limit?: string;
    },
  ) {
    return {
      data: await this.transactions.list(user.sub, {
        ...query,
        limit: query.limit === undefined ? undefined : Number(query.limit),
      }),
    };
  }

  @Get('export.csv')
  @Header('content-type', 'text/csv')
  @Header('content-disposition', 'attachment; filename="paysplit-transactions.csv"')
  async exportCsv(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query: { type?: TransactionType; from?: string; to?: string },
  ): Promise<string> {
    return this.transactions.exportCsv(user.sub, query);
  }

  @Get(':id/receipt')
  @Header('content-type', 'text/plain')
  async receipt(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string): Promise<string> {
    return this.transactions.receipt(user.sub, id);
  }

  @Get(':id')
  async get(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return { data: await this.transactions.get(user.sub, id) };
  }
}
