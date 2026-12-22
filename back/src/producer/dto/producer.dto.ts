import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { RICH_TEXT_MAX, richText } from '../../common/rich-text';

/**
 * Body of PUT /producer/:id/profile (ADR 0008, section 11). Every field is optional: what is
 * missing stays as it is. A position is either `plusCode` or `latitude` with `longitude`;
 * `null` clears it.
 */
export class ProducerProfileRequestDto {
  // Not @IsOptional: it lets null through, and the column has no null.
  @ValidateIf((_, value) => value !== undefined)
  @Transform(richText)
  @IsString()
  @MaxLength(RICH_TEXT_MAX)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  /** A full Plus Code, 8 or 10 digits (T6). */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  plusCode?: string | null;
}

export interface ProducerNetworkDto {
  id: number;
  name: string;
}

/** The profile of a producer. Without e-mail or phone: only the name, the text, the image and the position. */
export interface ProducerDto {
  id: number;
  firstName: string;
  lastName: string;
  /** HTML cleaned on write. */
  description: string;
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  /** The networks the caller may see where this account is a producer. */
  networks: ProducerNetworkDto[];
}

/** A point of the map of producers (V2): public, only the producers that have a position. */
export type ProducerMapPointDto = Omit<ProducerDto, 'description'> & {
  latitude: number;
  longitude: number;
};
