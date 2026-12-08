import { Controller, Get, Header, Inject, Query, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../../common/jwt-auth.guard';
import type { AccessTokenPayload } from '../../common/jwt-auth.guard';
import { LedgerExportService } from './ledger-export.service';

@Controller('ledger')
@UseGuards(JwtAuthGuard)
export class LedgerController {
  constructor(@Inject(LedgerExportService) private readonly ledgerExport: LedgerExportService) {}

  @Get('export.csv')
  @Header('content-type', 'text/csv')
  @Header('content-disposition', 'attachment; filename="paysplit-ledger.csv"')
  async export(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query: { from?: string; to?: string },
  ): Promise<string> {
    return this.ledgerExport.export(user.sub, query);
  }
}
