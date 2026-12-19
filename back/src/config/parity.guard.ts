import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

/** Answers 404, like an unknown route, while FEATURE_PARITE is off. */
@Injectable()
export class ParityGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.config.get<boolean>('FEATURE_PARITE') === true) return true;
    const req = context.switchToHttp().getRequest<Request>();
    throw new NotFoundException(`Cannot ${req.method} ${req.url}`);
  }
}

/** Marks a parity controller or route: hidden until the parity release (P00). */
export const Parity = () => UseGuards(ParityGuard);
