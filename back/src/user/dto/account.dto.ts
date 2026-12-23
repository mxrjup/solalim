import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { given } from './create-user.dto';

/** A phone number: at least 6 digits, with spaces, dots, dashes and brackets allowed. */
export const PHONE = /^\+?(?:[ .()-]*\d){6,}[ .()-]*$/;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** null or "" removes the number. Shared by PATCH /account and PUT /user/:id. */
export const PhoneField = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) => {
      const v = trim({ value });
      return v === '' ? null : v;
    }),
    ValidateIf((_, value) => value !== undefined && value !== null),
    IsString(),
    MaxLength(20),
    Matches(PHONE, { message: 'phone must be a phone number' }),
  );

/** Body of PATCH /account (inventory C11). The address is not changed here: an admin does it. */
export class UpdateAccountDto {
  @ValidateIf(given)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName?: string;

  @ValidateIf(given)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName?: string;

  @PhoneField()
  phone?: string | null;
}

/** GET and PATCH /account: the caller's own details. */
export interface AccountDto {
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
}
