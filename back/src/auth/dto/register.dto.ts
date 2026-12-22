import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PHONE } from '../../user/dto/account.dto';
import { normalizeEmail } from '../password';
import { formatName } from '../names';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const name = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? formatName(value) : value;

/** Body of POST /auth/register (inventory V4). The second password field is the screen's job. */
export class RegisterDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail()
  @Matches(/^\S+$/, { message: 'email must not contain spaces' }) // the database refuses them too
  @MaxLength(254)
  email: string;

  @Transform(name)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @Transform(name)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  /** "" or null: no number. */
  @Transform(({ value }: { value: unknown }) => {
    const v = trim({ value });
    return v === '' ? undefined : v;
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(PHONE, {
    message: 'phone must be a phone number',
  })
  phone?: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password: string;
}
