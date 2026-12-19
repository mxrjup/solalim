import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { given } from './create-user.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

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

  /** null or "" removes the number. */
  @Transform(({ value }: { value: unknown }) => {
    const v = trim({ value });
    return v === '' ? null : v;
  })
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(20)
  @Matches(/^\+?(?:[ .()-]*\d){6,}[ .()-]*$/, {
    message: 'phone must be a phone number',
  })
  phone?: string | null;
}

/** GET and PATCH /account: the caller's own details. */
export interface AccountDto {
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
}
