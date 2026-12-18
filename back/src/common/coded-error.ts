import { HttpException } from '@nestjs/common';

/** The error codes of ADR 0005 travel in `code`: the screen reads it. */
export const coded = (
  status: number,
  message: string,
  error: string,
  code: string,
) => new HttpException({ statusCode: status, error, message, code }, status);
