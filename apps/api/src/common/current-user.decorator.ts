import { createParamDecorator } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';

import type { AccessTokenPayload } from './jwt-auth.guard';

/** Injects the authenticated user from the access token. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessTokenPayload =>
    context.switchToHttp().getRequest<{ user: AccessTokenPayload }>().user,
);
