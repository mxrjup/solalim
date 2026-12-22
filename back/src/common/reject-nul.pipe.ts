import {
  ArgumentMetadata,
  BadRequestException,
  PipeTransform,
} from '@nestjs/common';

/** True when a text, at any depth of the value, holds a NUL character. */
const hasNul = (value: unknown): boolean => {
  if (typeof value === 'string') return value.includes('\0');
  if (Array.isArray(value)) return value.some(hasNul);
  if (value && typeof value === 'object')
    return Object.entries(value).some(([k, v]) => hasNul(k) || hasNul(v));
  return false;
};

/**
 * PostgreSQL refuses the NUL character in a text, and the request then fails with 500.
 * One global rule for every body, query and path parameter: 400 (#387). It runs before the
 * ValidationPipe. Files (`custom`) are not read: they are binary.
 */
export class RejectNulPipe implements PipeTransform {
  transform(value: unknown, { type }: ArgumentMetadata): unknown {
    if (type !== 'custom' && hasNul(value))
      throw new BadRequestException([
        'a text must not contain the NUL character',
      ]);
    return value;
  }
}
