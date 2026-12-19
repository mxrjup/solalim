import { ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import {
  normalizeIp,
  ThrottlerGuard,
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthRequest } from './auth.types';
import { normalizeEmail } from './password';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** The address as typed, normalized before validation: "A@x.fr " and "a@x.fr" share a counter. */
const email = (req: Request) => {
  const value: unknown = (req.body as { email?: unknown } | undefined)?.email;
  // 254: the longest valid address (LoginDto). A longer text must not grow the memory store.
  return typeof value === 'string' ? normalizeEmail(value.slice(0, 254)) : '';
};

/**
 * Limits of ADR 0005, section 4. Login: 5 tries per IP + address, 30 per IP. Password change:
 * 5 per account. Never per address alone: anyone could lock any account. Memory store: one instance.
 */
export const THROTTLE_OPTIONS: ThrottlerModuleOptions = {
  setHeaders: false,
  // Same ttl: the library keeps this order. "ip" first: once an IP is blocked, it creates no more IP + address keys.
  throttlers: [
    { name: 'ip', ttl: FIFTEEN_MINUTES, limit: 30 },
    {
      name: 'ipEmail',
      ttl: FIFTEEN_MINUTES,
      limit: 5,
      // Same IPv6 /64 grouping as the "ip" counter: one subscriber cannot change address at each try.
      getTracker: (req: Request) =>
        `${normalizeIp(req.ip ?? '')}|${email(req)}`,
    },
    {
      name: 'account',
      ttl: FIFTEEN_MINUTES,
      limit: 5,
      getTracker: (req: AuthRequest) => String(req.user?.id),
    },
  ],
};

/** 429 in the API's error format, with a plain Retry-After (the library adds the throttler name to it). */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', String(detail.timeToBlockExpire));
    throw new HttpException(
      {
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Too Many Requests',
      },
      429,
    );
  }
}
