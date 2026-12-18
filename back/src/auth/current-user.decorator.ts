import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthRequest } from './auth.types';

/** The account of the session. On a `@Public()` route: undefined for a visitor. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().user,
);
