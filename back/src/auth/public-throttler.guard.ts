import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { LoginThrottlerGuard } from './login-throttler.guard';
import { IS_PUBLIC } from './public.decorator';

/** Reads per minute, per address and per route. High on purpose: a school or an office shares one address (ADR 0005, section 7). */
export const PUBLIC_READ_LIMIT = 300;

/** Limits every public read (#386). Its own counter: the tries of the login routes do not change. */
@Injectable()
export class PublicThrottlerGuard extends LoginThrottlerGuard {
  async onModuleInit(): Promise<void> {
    await super.onModuleInit();
    this.throttlers = [
      { name: 'publicRead', ttl: 60_000, limit: PUBLIC_READ_LIMIT },
    ];
  }

  protected shouldSkip(context: ExecutionContext): Promise<boolean> {
    const { method } = context.switchToHttp().getRequest<Request>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    return Promise.resolve(
      !isPublic || (method !== 'GET' && method !== 'HEAD'),
    );
  }
}
