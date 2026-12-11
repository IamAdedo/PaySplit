import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FieldEncryption, verifyTotp } from '@paysplit/shared';
import type { AdminLoginInput, AdminSalaryPayinInput } from '@paysplit/shared';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../../prisma.service';
import { PasswordService } from '../auth/password.service';
import { adminJwtSecret } from './admin.guard';

export const ADMIN_TOKEN_TTL_SECONDS = 15 * 60;

@Injectable()
export class AdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(FieldEncryption) private readonly encryption: FieldEncryption,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  /** Admin login: password + TOTP (MFA), per S10. */
  async login(input: AdminLoginInput): Promise<{
    accessToken: string;
    role: string;
    expiresInSeconds: number;
  }> {
    const admin = await this.prisma.adminUser.findUnique({ where: { email: input.email } });
    if (!admin || !admin.passwordHash || !admin.mfaSecretEnc) {
      throw new UnauthorizedException('invalid credentials');
    }
    if (!(await this.passwords.verify(admin.passwordHash, input.password))) {
      throw new UnauthorizedException('invalid credentials');
    }
    const secret = this.encryption.decrypt(admin.mfaSecretEnc);
    if (!verifyTotp(secret, input.totp, Date.now())) {
      throw new UnauthorizedException('invalid credentials');
    }

    const accessToken = await this.jwt.signAsync(
      { sub: admin.id, role: admin.role, purpose: 'admin' },
      { secret: adminJwtSecret(), expiresIn: ADMIN_TOKEN_TTL_SECONDS },
    );
    await this.prisma.auditLog.create({
      data: {
        actorType: 'admin',
        actorId: admin.id,
        action: 'admin.login',
        entity: 'admin_user',
        entityId: admin.id,
      },
    });
    return { accessToken, role: admin.role, expiresInSeconds: ADMIN_TOKEN_TTL_SECONDS };
  }

  async listUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        kycStatus: true,
        createdAt: true,
      },
    });
  }

  async listCycles(status?: string) {
    const cycles = await this.prisma.cycle.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { email: true } },
        payouts: { select: { status: true } },
      },
    });
    return cycles.map((cycle) => ({
      id: cycle.id,
      userId: cycle.userId,
      userEmail: cycle.user.email,
      period: cycle.period.toISOString().slice(0, 10),
      status: cycle.status,
      incomeKobo: Number(cycle.incomeKobo),
      totalDebitKobo: Number(cycle.totalDebitKobo),
      executeAt: cycle.executeAt,
      completedAt: cycle.completedAt,
      createdAt: cycle.createdAt,
      payouts: cycle.payouts.map((payout) => payout.status),
    }));
  }

  async listPayouts(status?: string) {
    const payouts = await this.prisma.payout.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return payouts.map((payout) => ({
      id: payout.id,
      cycleId: payout.cycleId,
      destinationId: payout.destinationId,
      reference: payout.reference,
      amountKobo: Number(payout.amountKobo),
      feeKobo: Number(payout.feeKobo),
      status: payout.status,
      providerRef: payout.providerRef,
      firstAttemptAt: payout.firstAttemptAt,
      attempts: payout.attempts,
      createdAt: payout.createdAt,
    }));
  }

  /**
   * Manual payout retry (G2): never changes the reference. The payout is
   * re-queued and the worker retries it with the original reference.
   */
  async retryPayout(
    adminId: string,
    payoutId: string,
  ): Promise<{ id: string; status: string; reference: string }> {
    const payout = await this.prisma.payout.findUnique({ where: { id: payoutId } });
    if (!payout) {
      throw new NotFoundException('payout not found');
    }
    if (payout.status !== 'failed_retryable' && payout.status !== 'pending') {
      throw new BadRequestException(`cannot retry a payout in state ${payout.status}`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.payout.update({
        where: { id: payoutId },
        data: { status: 'failed_retryable' },
      });
      await tx.auditLog.create({
        data: {
          actorType: 'admin',
          actorId: adminId,
          action: 'admin.payout_retry_requested',
          entity: 'payout',
          entityId: payoutId,
          before: { status: payout.status },
          after: { status: 'failed_retryable' },
        },
      });
      return row;
    });
    return { id: updated.id, status: updated.status, reference: updated.reference };
  }

  async listReconciliation() {
    return this.prisma.auditLog.findMany({
      where: { action: { in: ['reconciliation.mismatch', 'reconciliation.resolved'] } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async resolveReconciliation(
    adminId: string,
    auditId: string,
  ): Promise<{ id: string; resolvedAuditId: string }> {
    const entry = await this.prisma.auditLog.findUnique({ where: { id: auditId } });
    if (!entry || entry.action !== 'reconciliation.mismatch') {
      throw new NotFoundException('reconciliation item not found');
    }
    const resolved = await this.prisma.auditLog.create({
      data: {
        actorType: 'admin',
        actorId: adminId,
        action: 'reconciliation.resolved',
        entity: entry.entity,
        entityId: entry.entityId,
        after: { resolvedAuditId: entry.id },
      },
    });
    return { id: resolved.id, resolvedAuditId: entry.id };
  }

  /** Resumes a cycle paused by the kill switch, re-entering the planning flow. */
  async resumeCycle(adminId: string, cycleId: string): Promise<{ id: string; status: string }> {
    const cycle = await this.prisma.cycle.findUnique({ where: { id: cycleId } });
    if (!cycle) {
      throw new NotFoundException('cycle not found');
    }
    if (cycle.status !== 'paused_by_admin') {
      throw new BadRequestException('cycle is not paused by an admin');
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.cycle.updateMany({
        where: { id: cycleId, status: 'paused_by_admin' },
        data: { status: 'awaiting_income' },
      });
      if (result.count !== 1) {
        throw new ConflictException('cycle state changed concurrently');
      }
      await tx.auditLog.create({
        data: {
          actorType: 'admin',
          actorId: adminId,
          action: 'admin.cycle_resumed',
          entity: 'cycle',
          entityId: cycleId,
          before: { status: 'paused_by_admin' },
          after: { status: 'awaiting_income' },
        },
      });
      return { id: cycleId, status: 'awaiting_income' };
    });
  }

  /**
   * Queues a sandbox salary pay-in for a verified user with an active salary
   * account. The worker confirms it, posts the salary receipt and runs the split.
   */
  async initiateSalaryPayin(
    adminId: string,
    input: AdminSalaryPayinInput,
  ): Promise<{ id: string; reference: string; amountKobo: number; status: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) {
      throw new NotFoundException('user not found');
    }
    if (user.kycStatus !== 'verified') {
      throw new BadRequestException('user is not KYC verified');
    }
    const salaryAccount = await this.prisma.salaryAccount.findUnique({
      where: { userId: input.userId },
    });
    if (!salaryAccount || salaryAccount.status !== 'active') {
      throw new BadRequestException('user has no active salary account');
    }

    const payin = await this.prisma.adminSalaryPayin.create({
      data: {
        adminId,
        userId: input.userId,
        amountKobo: BigInt(input.amountKobo),
        reference: `pyin_${randomUUID()}`,
        status: 'pending',
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorType: 'admin',
        actorId: adminId,
        action: 'admin.salary_payin_initiated',
        entity: 'admin_salary_payin',
        entityId: payin.id,
        after: { userId: input.userId, amountKobo: input.amountKobo },
      },
    });
    return {
      id: payin.id,
      reference: payin.reference,
      amountKobo: Number(payin.amountKobo),
      status: payin.status,
    };
  }

  async listSalaryPayins() {
    const payins = await this.prisma.adminSalaryPayin.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return payins.map((payin) => ({
      id: payin.id,
      userId: payin.userId,
      reference: payin.reference,
      amountKobo: Number(payin.amountKobo),
      status: payin.status,
      executionId: payin.executionId,
      createdAt: payin.createdAt,
    }));
  }
}
