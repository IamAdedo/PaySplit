import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import type { AccessTokenPayload } from './jwt-auth.guard';

/**
 * Requires a fresh step-up token (obtained by verifying an OTP) for sensitive
 * actions such as adding a destination or changing the plan (PRD S8).
 * Must run after {@link JwtAuthGuard}.
 */
@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; user?: AccessTokenPayload }>();
    const token = request.headers['x-step-up-token'];
    if (!token) {
      throw new ForbiddenException('step-up verification required');
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; purpose?: string }>(token);
      if (payload.purpose !== 'step_up' || payload.sub !== request.user?.sub) {
        throw new Error('invalid step-up token');
      }
      return true;
    } catch {
      throw new ForbiddenException('invalid step-up token');
    }
  }
}
