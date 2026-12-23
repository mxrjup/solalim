import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { RICH_TEXT_MAX, richText } from '../../common/rich-text';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const toNumber = ({ value }: { value: unknown }) =>
  value === '' || value === undefined ? undefined : Number(value);

// Multipart sends text: "true" and "false" become booleans, anything else fails @IsBoolean.
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Multipart body of POST /network and PUT /network/:id. The image is the "file" part. */
export class NetworkRequestDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  /** Rich text (ADR 0008, section 9): cleaned here, then the length is checked on the cleaned text. */
  @Transform(richText)
  @IsOptional()
  @IsString()
  @MaxLength(RICH_TEXT_MAX)
  description?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  /** INSEE code of the commune (for example 34172 or 2A004). The region comes from it. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @Matches(/^(\d{5}|2[AB]\d{3})$/)
  communeCode?: string;

  /** Position of the network: both or none. Left out with a commune: the centre of the commune. */
  @Transform(toNumber)
  @ValidateIf(
    (o: NetworkRequestDto) =>
      o.longitude !== undefined || o.latitude !== undefined,
  )
  @IsLatitude()
  latitude?: number;

  @Transform(toNumber)
  @ValidateIf(
    (o: NetworkRequestDto) =>
      o.longitude !== undefined || o.latitude !== undefined,
  )
  @IsLongitude()
  longitude?: number;

  /** Position as a full Plus Code of 8 or 10 digits (T6), instead of `latitude` and `longitude` (#384). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  plusCode?: string;

  /** `true`: the position goes back to the centre of the commune (a multipart body cannot send null). */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  resetPosition?: boolean;

  /** Left out: true on creation, unchanged on update. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  visible?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;
}

/** Query of GET /network/page/:page. */
export class NetworkListQueryDto {
  /** INSEE code of a region (for example 76 for Occitanie). */
  @IsOptional()
  @Matches(/^\d{2,3}$/)
  region?: string;

  /** Words to look for in the name, short description, commune and department (T5). Case and accents ignored. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** `manage`: only the networks the caller manages or produces for, hidden ones included (ADR 0005, section 10). */
  @IsOptional()
  @IsIn(['manage'])
  scope?: 'manage';
}

/** Query of GET /network/options: the networks the caller manages, to pick a referent's networks. */
export class NetworkOptionsQueryDto {
  /** Start of the name, case ignored. Left out: the first networks by name. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
