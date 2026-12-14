import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type {
  LoginInput,
  ResetPasswordInput,
  SetPasswordInput,
  SignupInput,
  VerifyOtpInput,
} from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BREACHED_PASSWORD_CHECKER, OTP_TTL_MS } from './auth.constants';
import type { BreachedPasswordChecker } from './auth.constants';
import { OtpService } from './otp.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { SESSION_REFRESH_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS } from './token.service';
import type { AuthTokens } from './token.service';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export type PublicUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  status: string;
  kycStatus: string;
  legalName: string | null;
};

export type AuthResult = { user: PublicUser; tokens: AuthTokens };

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    status: user.status,
    kycStatus: user.kycStatus,
    legalName: user.legalName,
  };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(BREACHED_PASSWORD_CHECKER) private readonly breached: BreachedPasswordChecker,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async signup(input: SignupInput): Promise<{ userId: string; otpExpiresAt: Date }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('email already registered');
    }

    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        status: 'pending_verification',
        kycStatus: 'unverified',
      },
    });

    const { expiresAt, code } = await this.otp.request(user.id, 'signup');
    await this.notifications.notify({
      userId: user.id,
      template: 'otp_signup',
      channels: ['email'],
      data: { code, link: await this.verificationLink(user) },
    });
    return { userId: user.id, otpExpiresAt: expiresAt };
  }

  /** Absolute URL of the click-through verification page (web app). */
  private async verificationLink(user: Pick<User, 'id'>): Promise<string> {
    const token = await this.tokens.issueEmailVerificationToken(user);
    const origin = (process.env.APP_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
    return `${origin}/verify-email/${token}`;
  }

  async resendOtp(email: string): Promise<{ expiresAt: Date }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Same shape and status as a real account: never confirm existence.
      return { expiresAt: new Date(Date.now() + OTP_TTL_MS) };
    }
    try {
      const { expiresAt, code } = await this.otp.request(user.id, 'signup');
      await this.notifications.notify({
        userId: user.id,
        template: 'otp_signup',
        channels: ['email'],
        data: { code, link: await this.verificationLink(user) },
      });
      return { expiresAt };
    } catch {
      // Rate-limited resends must not reveal that the account exists.
      return { expiresAt: new Date(Date.now() + OTP_TTL_MS) };
    }
  }

  /** Verifies the signup OTP and returns a short-lived token for setting the password. */
  async verifyOtp(
    input: VerifyOtpInput,
  ): Promise<{ setupToken: string; expiresInSeconds: number }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw new BadRequestException('Invalid verification code');
    }
    await this.otp.verify(user.id, 'signup', input.code);
    return this.tokens.issueSetupToken(user);
  }

  /** Exchanges the signed link token for the short-lived setup token. */
  async verifyEmailLink(token: string): Promise<{ setupToken: string; expiresInSeconds: number }> {
    const userId = await this.tokens.verifyEmailVerificationToken(token);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('invalid verification token');
    }
    return this.tokens.issueSetupToken(user);
  }

  /** Completes account creation: sets the password and activates the account. */
  async setPassword(setupToken: string, input: SetPasswordInput): Promise<AuthResult> {
    const userId = await this.tokens.verifySetupToken(setupToken);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('invalid setup token');
    }
    if (user.status === 'active') {
      throw new BadRequestException('account setup is already complete');
    }
    if (await this.breached.isBreached(input.password)) {
      throw new BadRequestException('password has appeared in a breach, choose another');
    }
    const passwordHash = await this.passwords.hash(input.password);
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, status: 'active' },
    });
    return { user: toPublicUser(updated), tokens: await this.tokens.issue(updated) };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // Always verify against a hash, even for an unknown email, so response
    // time does not reveal whether the account exists.
    const passwordHash = user?.passwordHash ?? (await this.dummyHash());
    const valid = await this.passwords.verify(passwordHash, input.password);

    if (!user || !user.passwordHash || !valid) {
      if (user) {
        await this.recordFailedLogin(user.id);
      }
      throw new UnauthorizedException('invalid credentials');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      // Deliberately the same generic answer as a bad password.
      throw new UnauthorizedException('invalid credentials');
    }

    if (user.status !== 'active') {
      throw new ForbiddenException('account is not verified');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    return {
      user: toPublicUser(user),
      tokens: await this.tokens.issue(
        user,
        input.remember === false ? SESSION_REFRESH_TOKEN_TTL_MS : REFRESH_TOKEN_TTL_MS,
      ),
    };
  }

  private dummyHashPromise?: Promise<string>;

  private dummyHash(): Promise<string> {
    this.dummyHashPromise ??= this.passwords.hash('paysplit-dummy-password');
    return this.dummyHashPromise;
  }

  private async recordFailedLogin(userId: string): Promise<void> {
    // Atomic increment: parallel attempts cannot overwrite each other.
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: { increment: 1 } },
    });
    if (updated.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + LOGIN_LOCK_MS) },
      });
    }
  }

  /** Starts a password reset without revealing whether the account exists. */
  async forgotPassword(email: string): Promise<{ requested: true }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const { code } = await this.otp.request(user.id, 'password_reset');
      await this.notifications.notify({
        userId: user.id,
        template: 'otp_reset',
        channels: ['email', 'sms'],
        data: { code },
      });
    }
    return { requested: true };
  }

  /** Completes a password reset and revokes every existing session. */
  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw new BadRequestException('invalid reset request');
    }
    await this.otp.verify(user.id, 'password_reset', input.code);
    if (await this.breached.isBreached(input.password)) {
      throw new BadRequestException('password has appeared in a breach, choose another');
    }
    const passwordHash = await this.passwords.hash(input.password);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    return this.tokens.rotate(refreshToken);
  }

  /** Sends a fresh OTP for a sensitive action (S8). */
  async requestStepUp(userId: string): Promise<{ expiresAt: Date }> {
    const { expiresAt, code } = await this.otp.request(userId, 'step_up');
    await this.notifications.notify({
      userId,
      template: 'otp_step_up',
      channels: ['email', 'sms'],
      data: { code },
    });
    return { expiresAt };
  }

  /** Exchanges a valid step-up OTP for a short-lived step-up token (S8). */
  async verifyStepUp(
    userId: string,
    code: string,
  ): Promise<{ stepUpToken: string; expiresInSeconds: number }> {
    await this.otp.verify(userId, 'step_up', code);
    return this.tokens.issueStepUpToken({ id: userId });
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('unknown user');
    }
    return toPublicUser(user);
  }
}
