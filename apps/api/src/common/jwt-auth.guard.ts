import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export type AccessTokenPayload = { sub: string; email: string };

type RequestWithAuth = {
  headers: Record<string, string | undefined>;
  user?: AccessTokenPayload;
};

/** Validates the Bearer access token (PRD A2/S2). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('missing bearer token');
    }
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload & { purpose?: string }>(
        header.slice('Bearer '.length),
      );
      if (payload.purpose !== 'access') {
        throw new Error('not an access token');
      }
      request.user = { sub: payload.sub, email: payload.email };
      return true;
    } catch {
      throw new UnauthorizedException('invalid access token');
    }
  }
}
