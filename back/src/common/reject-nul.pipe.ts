import {
  ArgumentMetadata,
  BadRequestException,
  PipeTransform,
} from '@nestjs/common';

/** True when a text, at any depth of the value, holds a NUL character. A loop, not a recursion: a very deep body cannot overflow the stack. */
const hasNul = (value: unknown): boolean => {
  const todo = [value];
  while (todo.length) {
    const item = todo.pop();
    if (typeof item === 'string') {
      if (item.includes('\0')) return true;
    } else if (Array.isArray(item))
      for (const v of item as unknown[]) todo.push(v);
    else if (item && typeof item === 'object')
      for (const [key, v] of Object.entries(item)) todo.push(key, v);
  }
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
