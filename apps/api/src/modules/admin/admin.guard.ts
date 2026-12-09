import { ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export type AdminTokenPayload = { sub: string; role: string };

export function adminJwtSecret(): string {
  return process.env.ADMIN_JWT_SECRET ?? 'dev-admin-secret-change-me';
}

/** Validates the short-lived admin JWT (role + MFA already verified at login). */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; admin?: AdminTokenPayload }>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('missing admin token');
    }
    try {
      const payload = await this.jwt.verifyAsync<AdminTokenPayload & { purpose?: string }>(
        header.slice('Bearer '.length),
        { secret: adminJwtSecret() },
      );
      if (payload.purpose !== 'admin' || !payload.role) {
        throw new Error('not an admin token');
      }
      request.admin = { sub: payload.sub, role: payload.role };
      return true;
    } catch {
      throw new ForbiddenException('invalid admin token');
    }
  }
}
