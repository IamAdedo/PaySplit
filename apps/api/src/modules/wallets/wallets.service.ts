import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma, Wallet } from '@prisma/client';
import type { WalletCreateInput, WalletMoveInput, WalletUpdateInput } from '@paysplit/shared';
import { randomUUID } from 'node:crypto';

import { killSwitchEnabled } from '../../common/kill-switch';
import { PrismaService } from '../../prisma.service';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9-]{8,100}$/;

export type WalletView = {
  id: string;
  name: string;
  category: string;
  targetKobo: number | null;
  description: string | null;
  balanceKobo: number;
  targetProgressBps: number | null;
  createdAt: Date;
};

@Injectable()
export class WalletsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(userId: string, input: WalletCreateInput): Promise<WalletView> {
    const wallet = await this.prisma.wallet.create({
      data: {
        userId,
        name: input.name,
        category: input.category,
        targetKobo: input.targetKobo === undefined ? null : BigInt(input.targetKobo),
        description: input.description ?? null,
      },
    });
    return this.toView(wallet, 0);
  }

  async list(userId: string): Promise<WalletView[]> {
    const wallets = await this.prisma.wallet.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    const balances = await this.balances(wallets.map((wallet) => wallet.id));
    return wallets.map((wallet) => this.toView(wallet, balances.get(wallet.id) ?? 0));
  }

  async get(userId: string, walletId: string): Promise<WalletView> {
    const wallet = await this.findOwned(userId, walletId);
    return this.toView(wallet, await this.balanceKobo(walletId));
  }

  async update(userId: string, walletId: string, input: WalletUpdateInput): Promise<WalletView> {
    await this.findOwned(userId, walletId);
    const updated = await this.prisma.wallet.update({
      where: { id: walletId },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.category === undefined ? {} : { category: input.category }),
        ...(input.targetKobo === undefined ? {} : { targetKobo: BigInt(input.targetKobo) }),
        ...(input.description === undefined ? {} : { description: input.description }),
      },
    });
    return this.toView(updated, await this.balanceKobo(walletId));
  }

  /**
   * Requests an internal movement from the wallet back to the salary account
   * (PRD v2 FR-11). The worker posts the ledger entries; the reference is
   * persisted before any processing.
   *
   * The request is serialized on the wallet row and reserves funds already
   * held by pending movements, so two concurrent requests can never overdraw
   * the wallet. The Idempotency-Key makes a retried request replay the first
   * result instead of creating a second movement.
   */
  async moveToSalary(
    userId: string,
    walletId: string,
    input: WalletMoveInput,
    idempotencyKey?: string,
  ): Promise<{ id: string; reference: string; amountKobo: number; status: string }> {
    if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
      throw new BadRequestException('a valid Idempotency-Key header is required');
    }
    if (await killSwitchEnabled(this.prisma)) {
      throw new ServiceUnavailableException('money movement is temporarily paused');
    }
    await this.findOwned(userId, walletId);

    const scope = `wallet.move:${userId}`;
    const where = { scope_key: { scope, key: idempotencyKey } };
    const existing = await this.prisma.idempotencyKey.findUnique({ where });
    if (existing?.response) {
      return existing.response as {
        id: string;
        reference: string;
        amountKobo: number;
        status: string;
      };
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // One lock per wallet serializes concurrent move requests.
        await tx.$queryRaw`
          SELECT "id" FROM "wallets"
          WHERE "id" = ${walletId}::uuid AND "user_id" = ${userId}::uuid
          FOR UPDATE
        `;
        const balance = await this.balanceKobo(walletId, tx);
        const pending = await tx.walletMovement.aggregate({
          where: {
            walletId,
            direction: 'to_salary',
            status: { in: ['pending', 'processing'] },
          },
          _sum: { amountKobo: true },
        });
        const available = balance - Number(pending._sum.amountKobo ?? 0n);
        if (input.amountKobo > available) {
          throw new BadRequestException('amount exceeds the available wallet balance');
        }

        await tx.idempotencyKey.create({
          data: {
            scope,
            key: idempotencyKey,
            requestHash: `wallet-move:${walletId}:${input.amountKobo}`,
          },
        });
        const movement = await tx.walletMovement.create({
          data: {
            walletId,
            userId,
            amountKobo: BigInt(input.amountKobo),
            direction: 'to_salary',
            reference: `wmv_${randomUUID()}`,
            status: 'pending',
          },
        });
        const result = {
          id: movement.id,
          reference: movement.reference,
          amountKobo: Number(movement.amountKobo),
          status: movement.status,
        };
        await tx.idempotencyKey.update({ where, data: { response: result } });
        return result;
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'P2002') {
        throw error;
      }
      const claimed = await this.prisma.idempotencyKey.findUnique({ where });
      if (claimed?.response) {
        return claimed.response as {
          id: string;
          reference: string;
          amountKobo: number;
          status: string;
        };
      }
      throw new ConflictException('a request with this Idempotency-Key is already in progress');
    }
  }

  async remove(userId: string, walletId: string): Promise<void> {
    await this.findOwned(userId, walletId);
    if ((await this.balanceKobo(walletId)) !== 0) {
      throw new ConflictException('wallet has a non-zero balance');
    }
    if ((await this.prisma.splitRule.count({ where: { walletId } })) > 0) {
      throw new ConflictException('wallet is used by a split rule');
    }
    await this.prisma.wallet.delete({ where: { id: walletId } });
  }

  private async findOwned(userId: string, walletId: string): Promise<Wallet> {
    const wallet = await this.prisma.wallet.findFirst({ where: { id: walletId, userId } });
    if (!wallet) {
      throw new NotFoundException('wallet not found');
    }
    return wallet;
  }

  private async balanceKobo(
    walletId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<number> {
    const account = await db.ledgerAccount.findUnique({
      where: { code: `ext:wallet:${walletId}` },
    });
    if (!account) {
      return 0;
    }
    const sum = await db.ledgerEntry.aggregate({
      where: { accountId: account.id },
      _sum: { amountKobo: true },
    });
    return Number(sum._sum.amountKobo ?? 0n);
  }

  private async balances(walletIds: string[]): Promise<Map<string, number>> {
    const accounts = await this.prisma.ledgerAccount.findMany({
      where: { code: { in: walletIds.map((id) => `ext:wallet:${id}`) } },
    });
    const entries = await this.prisma.ledgerEntry.groupBy({
      by: ['accountId'],
      where: { accountId: { in: accounts.map((account) => account.id) } },
      _sum: { amountKobo: true },
    });
    const byAccount = new Map(
      entries.map((entry) => [entry.accountId, Number(entry._sum.amountKobo ?? 0n)]),
    );
    const result = new Map<string, number>();
    for (const account of accounts) {
      result.set(account.code.replace('ext:wallet:', ''), byAccount.get(account.id) ?? 0);
    }
    return result;
  }

  private toView(wallet: Wallet, balanceKobo: number): WalletView {
    const targetKobo = wallet.targetKobo === null ? null : Number(wallet.targetKobo);
    return {
      id: wallet.id,
      name: wallet.name,
      category: wallet.category,
      targetKobo,
      description: wallet.description,
      balanceKobo,
      targetProgressBps:
        targetKobo !== null && targetKobo > 0
          ? Math.min(Math.floor((balanceKobo * 10_000) / targetKobo), 10_000)
          : null,
      createdAt: wallet.createdAt,
    };
  }
}
