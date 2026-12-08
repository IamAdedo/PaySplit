import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma.service';

export type LedgerExportRange = { from?: string; to?: string };

function parseDate(value: string | undefined, label: string): Date | undefined {
  if (value === undefined) {
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`invalid ${label} date`);
  }
  return date;
}

/** CSV export of a user's ledger entries (E3). */
@Injectable()
export class LedgerExportService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async export(userId: string, range: LedgerExportRange): Promise<string> {
    const from = parseDate(range.from, 'from');
    const to = parseDate(range.to, 'to');

    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        transaction: {
          cycle: { userId },
          ...(from || to
            ? {
                postedAt: {
                  ...(from ? { gte: from } : {}),
                  ...(to ? { lte: to } : {}),
                },
              }
            : {}),
        },
      },
      include: {
        transaction: { select: { id: true, kind: true, postedAt: true, cycleId: true } },
        account: { select: { code: true } },
      },
      orderBy: [{ transaction: { postedAt: 'asc' } }, { id: 'asc' }],
    });

    const header = 'transaction_id,posted_at,cycle_id,kind,account_code,amount_kobo';
    const rows = entries.map((entry) =>
      [
        entry.transaction.id,
        entry.transaction.postedAt.toISOString(),
        entry.transaction.cycleId ?? '',
        entry.transaction.kind,
        entry.account.code,
        entry.amountKobo.toString(),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }
}
