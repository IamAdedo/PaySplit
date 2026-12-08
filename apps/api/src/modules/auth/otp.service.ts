import { createHash, timingSafeEqual } from 'node:crypto';

import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { OtpCode } from '@prisma/client';

import { PrismaService } from '../../prisma.service';
import {
  OTP_CODE_GENERATOR,
  OTP_LOCK_MS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS,
  OTP_RESEND_WINDOW_MS,
  OTP_TTL_MS,
} from './auth.constants';
import type { OtpCodeGenerator } from './auth.constants';

/** One-time codes: 10-minute expiry, 5 attempts, 15-minute lock, resend limits. */
@Injectable()
export class OtpService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OTP_CODE_GENERATOR) private readonly generateCode: OtpCodeGenerator,
  ) {}

  async request(userId: string, purpose: string): Promise<{ expiresAt: Date; code: string }> {
    const recentSends = await this.prisma.otpCode.count({
      where: { userId, purpose, createdAt: { gte: new Date(Date.now() - OTP_RESEND_WINDOW_MS) } },
    });
    if (recentSends >= OTP_MAX_SENDS) {
      throw new HttpException(
        'Too many verification codes requested, try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const now = new Date();
    await this.prisma.otpCode.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: now },
    });

    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const code = this.generateCode();
    await this.prisma.otpCode.create({
      data: {
        userId,
        channel: 'email',
        purpose,
        codeHash: this.hashCode(userId, code),
        expiresAt,
      },
    });
    return { expiresAt, code };
  }

  async verify(userId: string, purpose: string, code: string): Promise<void> {
    const record = await this.prisma.otpCode.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) {
      throw new BadRequestException('No pending verification code');
    }
    if (record.lockedUntil && record.lockedUntil > new Date()) {
      throw new HttpException('Too many failed attempts, try again later', HttpStatus.LOCKED);
    }
    if (record.expiresAt <= new Date()) {
      throw new BadRequestException('Verification code expired');
    }

    if (!this.matches(record, userId, code)) {
      const attempts = record.attempts + 1;
      await this.prisma.otpCode.update({
        where: { id: record.id },
        data: {
          attempts,
          lockedUntil:
            attempts >= OTP_MAX_ATTEMPTS ? new Date(Date.now() + OTP_LOCK_MS) : record.lockedUntil,
        },
      });
      throw new BadRequestException('Invalid verification code');
    }

    await this.prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }

  private hashCode(userId: string, code: string): string {
    return createHash('sha256').update(`${userId}:${code}`).digest('hex');
  }

  private matches(record: OtpCode, userId: string, code: string): boolean {
    const expected = Buffer.from(this.hashCode(userId, code), 'hex');
    const actual = Buffer.from(record.codeHash, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
