import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INT } from '../../common/positive-int.pipe';
import { normalizeEmail } from '../../auth/password';

const GLOBAL_ROLES = {
  NONE: 'NONE',
  REGIONAL_ADMIN: 'REGIONAL_ADMIN',
  NATIONAL_ADMIN: 'NATIONAL_ADMIN',
} as const;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** A field that may be left out, but not sent as null. */
export const given = (_: unknown, value: unknown) => value !== undefined;

/** Body of POST /user (ADR 0005, "Routes des comptes"). */
export class CreateUserDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @ValidateIf(given)
  @IsEnum(GLOBAL_ROLES)
  globalRole?: keyof typeof GLOBAL_ROLES;

  @ValidateIf(given)
  @IsArray()
  @ArrayMaxSize(18)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_INT, { each: true })
  regionIds?: number[];

  @ValidateIf(given)
  @IsArray()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_INT, { each: true })
  referentNetworkIds?: number[];
}
