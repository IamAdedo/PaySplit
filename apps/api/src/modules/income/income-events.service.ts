import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { normalizePayerFingerprint } from '@paysplit/shared';
import type { IncomeEventConfirmInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

export type IncomeEventView = {
  id: string;
  amountKobo: number;
  narration: string | null;
  postedAt: Date;
  score: number | null;
  tier: string | null;
  status: string;
  createdAt: Date;
};

@Injectable()
export class IncomeEventsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(userId: string, status?: string): Promise<IncomeEventView[]> {
    const events = await this.prisma.incomeEvent.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return events.map((event) => this.toView(event));
  }

  /**
   * Confirm-first-salary (F3): the user confirms a medium-tier credit and its
   * payer fingerprint is remembered for future detection.
   */
  async confirm(
    userId: string,
    eventId: string,
    input: IncomeEventConfirmInput,
  ): Promise<IncomeEventView> {
    const event = await this.prisma.incomeEvent.findFirst({
      where: { id: eventId, userId },
    });
    if (!event) {
      throw new NotFoundException('income event not found');
    }
    if (event.status !== 'pending_confirmation') {
      throw new BadRequestException(`cannot confirm an income event in state ${event.status}`);
    }

    const fingerprint = input.payerFingerprint ?? normalizePayerFingerprint(event.narration ?? '');

    const updated = await this.prisma.$transaction(async (tx) => {
      const confirmed = await tx.incomeEvent.update({
        where: { id: eventId },
        data: { status: 'confirmed' },
      });
      if (fingerprint.length > 0) {
        await tx.incomeSource.create({
          data: {
            userId,
            payerFingerprint: fingerprint,
            expectedKobo: event.amountKobo,
            confirmedAt: new Date(),
          },
        });
      }
      return confirmed;
    });
    return this.toView(updated);
  }

  async reject(userId: string, eventId: string): Promise<IncomeEventView> {
    const event = await this.prisma.incomeEvent.findFirst({
      where: { id: eventId, userId },
    });
    if (!event) {
      throw new NotFoundException('income event not found');
    }
    if (event.status !== 'pending_confirmation') {
      throw new BadRequestException(`cannot reject an income event in state ${event.status}`);
    }
    const updated = await this.prisma.incomeEvent.update({
      where: { id: eventId },
      data: { status: 'rejected' },
    });
    return this.toView(updated);
  }

  private toView(event: {
    id: string;
    amountKobo: bigint;
    narration: string | null;
    postedAt: Date;
    score: number | null;
    tier: string | null;
    status: string;
    createdAt: Date;
  }): IncomeEventView {
    return {
      id: event.id,
      amountKobo: Number(event.amountKobo),
      narration: event.narration,
      postedAt: event.postedAt,
      score: event.score,
      tier: event.tier,
      status: event.status,
      createdAt: event.createdAt,
    };
  }
}
