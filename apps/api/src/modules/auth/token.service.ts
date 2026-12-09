import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';

import { PrismaService } from '../../prisma.service';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const STEP_UP_TTL_SECONDS = 5 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
};

/**
 * Access tokens are short-lived JWTs; refresh tokens are opaque random strings
 * stored hashed and rotated on every use (PRD A2/S2). Reuse of a rotated token
 * revokes the whole family.
 */
@Injectable()
export class TokenService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async issue(user: Pick<User, 'id' | 'email'>): Promise<AuthTokens> {
    return this.issueInFamily(user, randomUUID());
  }

  async rotate(refreshToken: string): Promise<AuthTokens> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(refreshToken) },
      include: { user: true },
    });
    if (!record) {
      throw new UnauthorizedException('invalid refresh token');
    }

    if (record.revokedAt || record.usedAt) {
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedException('refresh token reuse detected');
    }
    if (record.expiresAt <= new Date()) {
      throw new UnauthorizedException('refresh token expired');
    }

    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: record.id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedException('refresh token reuse detected');
    }

    return this.issueInFamily(record.user, record.familyId);
  }

  /** Revokes the token's family; idempotent for unknown tokens. */
  async revoke(refreshToken: string): Promise<void> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(refreshToken) },
    });
    if (record) {
      await this.revokeFamily(record.familyId);
    }
  }

  /** Short-lived token proving a fresh OTP for a sensitive action (S8). */
  async issueStepUpToken(user: Pick<User, 'id'>): Promise<{
    stepUpToken: string;
    expiresInSeconds: number;
  }> {
    const stepUpToken = await this.jwt.signAsync(
      { sub: user.id, purpose: 'step_up' },
      { expiresIn: STEP_UP_TTL_SECONDS },
    );
    return { stepUpToken, expiresInSeconds: STEP_UP_TTL_SECONDS };
  }

  private async issueInFamily(
    user: Pick<User, 'id' | 'email'>,
    familyId: string,
  ): Promise<AuthTokens> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, purpose: 'access' },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hash(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
