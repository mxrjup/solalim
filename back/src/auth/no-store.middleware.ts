import type { NextFunction, Request, Response } from 'express';

/** Answers about accounts are never cached (ADR 0005, section 1). */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
