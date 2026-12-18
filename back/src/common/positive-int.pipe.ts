import { BadRequestException, PipeTransform } from '@nestjs/common';

// PostgreSQL `integer` limit: Prisma answers 500 to a bigger value.
export const MAX_INT = 2_147_483_647;

/** Parses a path parameter as an integer in [1, max]. */
export class PositiveIntPipe implements PipeTransform<string, number> {
  constructor(private readonly max = MAX_INT) {}

  // The global ValidationPipe may already have turned the value into a number.
  transform(value: string | number): number {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > this.max)
      throw new BadRequestException(
        `Expected an integer between 1 and ${this.max}`,
      );
    return n;
  }
}
