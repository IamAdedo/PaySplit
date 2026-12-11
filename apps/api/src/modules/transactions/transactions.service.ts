import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma.service';

export type TransactionType =
  'salary_received' | 'wallet_allocation' | 'beneficiary_transfer' | 'wallet_to_salary';

export type TransactionStatus = 'pending' | 'success' | 'failed' | 'retrying';

export type TransactionView = {
  id: string;
  type: TransactionType;
  reference: string | null;
  amountKobo: number;
  status: TransactionStatus;
  description: string;
  destinationName: string | null;
  createdAt: Date;
};

export type TransactionListQuery = {
  type?: TransactionType;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function payinStatus(status: string): TransactionStatus {
  if (status === 'confirmed') return 'success';
  if (status === 'failed') return 'failed';
  return 'pending';
}

function lineStatus(status: string): TransactionStatus {
  if (status === 'success') return 'success';
  if (status === 'transfer_pending') return 'pending';
  if (status === 'transfer_retrying') return 'retrying';
  if (status.startsWith('transfer_')) return 'failed';
  return 'pending';
}

function movementStatus(status: string): TransactionStatus {
  if (status === 'success') return 'success';
  if (status === 'failed') return 'failed';
  if (status === 'retrying') return 'retrying';
  return 'pending';
}

@Injectable()
export class TransactionsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Unified, user-scoped transaction feed (PRD v2 FR-22). */
  async list(
    userId: string,
    query: TransactionListQuery,
  ): Promise<{
    items: TransactionView[];
    nextCursor: string | null;
  }> {
    const limit = Math.min(query.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    const cursor = query.cursor ? new Date(query.cursor) : undefined;
    if (
      (from && Number.isNaN(from.getTime())) ||
      (to && Number.isNaN(to.getTime())) ||
      (cursor && Number.isNaN(cursor.getTime()))
    ) {
      throw new BadRequestException('invalid date filter');
    }

    const window = {
      ...(cursor
        ? { lt: cursor }
        : from || to
          ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }
          : {}),
    };
    const dateFilter = Object.keys(window).length > 0 ? { createdAt: window } : {};
    const take = limit + 1;

    const wantSalary = query.type === undefined || query.type === 'salary_received';
    const wantLines =
      query.type === undefined ||
      query.type === 'wallet_allocation' ||
      query.type === 'beneficiary_transfer';
    const wantMovements = query.type === undefined || query.type === 'wallet_to_salary';

    const [payins, lines, movements] = await Promise.all([
      wantSalary
        ? this.prisma.adminSalaryPayin.findMany({
            where: { userId, ...dateFilter },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      wantLines
        ? this.prisma.splitExecutionLine.findMany({
            where: { execution: { userId }, ...dateFilter },
            include: { execution: true, wallet: true, beneficiary: true },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
      wantMovements
        ? this.prisma.walletMovement.findMany({
            where: { userId, ...dateFilter },
            include: { wallet: true },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : [],
    ]);

    const merged: TransactionView[] = [
      ...payins.map((payin) => ({
        id: payin.id,
        type: 'salary_received' as const,
        reference: payin.reference,
        amountKobo: Number(payin.amountKobo),
        status: payinStatus(payin.status),
        description: 'Salary received',
        destinationName: null,
        createdAt: payin.createdAt,
      })),
      ...lines.map((line) => ({
        id: line.id,
        type: (line.walletId ? 'wallet_allocation' : 'beneficiary_transfer') as TransactionType,
        reference: line.transferReference,
        amountKobo: Number(line.allocatedKobo),
        status: lineStatus(line.status),
        description: line.walletId
          ? `Allocated to ${line.wallet?.name ?? 'wallet'}`
          : `Transfer to ${line.beneficiary?.name ?? 'beneficiary'}`,
        destinationName: line.wallet?.name ?? line.beneficiary?.name ?? null,
        createdAt: line.createdAt,
      })),
      ...movements.map((movement) => ({
        id: movement.id,
        type: 'wallet_to_salary' as const,
        reference: movement.reference,
        amountKobo: Number(movement.amountKobo),
        status: movementStatus(movement.status),
        description:
          movement.direction === 'to_salary'
            ? `Moved from ${movement.wallet.name} to salary account`
            : `Allocated to ${movement.wallet.name}`,
        destinationName: movement.wallet.name,
        createdAt: movement.createdAt,
      })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));

    const items = merged.slice(0, limit);
    const nextCursor =
      merged.length > limit && items.length > 0
        ? (items[items.length - 1] as TransactionView).createdAt.toISOString()
        : null;
    return { items, nextCursor };
  }

  async get(userId: string, id: string): Promise<TransactionView> {
    const payin = await this.prisma.adminSalaryPayin.findFirst({ where: { id, userId } });
    if (payin) {
      return {
        id: payin.id,
        type: 'salary_received',
        reference: payin.reference,
        amountKobo: Number(payin.amountKobo),
        status: payinStatus(payin.status),
        description: 'Salary received',
        destinationName: null,
        createdAt: payin.createdAt,
      };
    }

    const line = await this.prisma.splitExecutionLine.findFirst({
      where: { id, execution: { userId } },
      include: { wallet: true, beneficiary: true },
    });
    if (line) {
      return {
        id: line.id,
        type: line.walletId ? 'wallet_allocation' : 'beneficiary_transfer',
        reference: line.transferReference,
        amountKobo: Number(line.allocatedKobo),
        status: lineStatus(line.status),
        description: line.walletId
          ? `Allocated to ${line.wallet?.name ?? 'wallet'}`
          : `Transfer to ${line.beneficiary?.name ?? 'beneficiary'}`,
        destinationName: line.wallet?.name ?? line.beneficiary?.name ?? null,
        createdAt: line.createdAt,
      };
    }

    const movement = await this.prisma.walletMovement.findFirst({
      where: { id, userId },
      include: { wallet: true },
    });
    if (movement) {
      return {
        id: movement.id,
        type: 'wallet_to_salary',
        reference: movement.reference,
        amountKobo: Number(movement.amountKobo),
        status: movementStatus(movement.status),
        description:
          movement.direction === 'to_salary'
            ? `Moved from ${movement.wallet.name} to salary account`
            : `Allocated to ${movement.wallet.name}`,
        destinationName: movement.wallet.name,
        createdAt: movement.createdAt,
      };
    }

    throw new NotFoundException('transaction not found');
  }

  /** Plain-text receipt for a completed transaction (PRD v2 FR-23). */
  async receipt(userId: string, id: string): Promise<string> {
    const transaction = await this.get(userId, id);
    return [
      'PaySplit - Transaction Receipt',
      '--------------------------------',
      `Transaction: ${transaction.id}`,
      `Type:        ${transaction.type}`,
      `Description: ${transaction.description}`,
      `Amount:      NGN ${(transaction.amountKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`,
      `Status:      ${transaction.status}`,
      `Reference:   ${transaction.reference ?? '-'}`,
      `Date:        ${transaction.createdAt.toISOString()}`,
      '--------------------------------',
      'This receipt reflects the authoritative transaction record.',
    ].join('\n');
  }

  /** CSV statement over the same unified feed (PRD v2 FR-22/23). */
  async exportCsv(
    userId: string,
    query: Omit<TransactionListQuery, 'cursor' | 'limit'>,
  ): Promise<string> {
    const all: TransactionView[] = [];
    let cursor: string | undefined;
    for (;;) {
      const page = await this.list(userId, { ...query, cursor, limit: MAX_LIMIT });
      all.push(...page.items);
      if (!page.nextCursor) {
        break;
      }
      cursor = page.nextCursor;
    }

    const header = 'id,type,description,reference,amount_kobo,status,created_at';
    const rows = all.map((transaction) =>
      [
        transaction.id,
        transaction.type,
        `"${transaction.description.replaceAll('"', '""')}"`,
        transaction.reference ?? '',
        transaction.amountKobo,
        transaction.status,
        transaction.createdAt.toISOString(),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }
}
