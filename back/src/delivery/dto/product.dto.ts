import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INT } from '../../common/positive-int.pipe';
import { RICH_TEXT_MAX, richText } from '../../common/rich-text';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** « 0,5 » and 0.5 both give « 0.5 »: quantities travel as text, never as floats (ADR 0008, section 3). */
const toDecimal = ({ value }: { value: unknown }) =>
  typeof value === 'number'
    ? String(value)
    : typeof value === 'string'
      ? value.trim().replace(',', '.')
      : value;

/** At most 7 digits before the point and 3 after: Decimal(10,3). */
const DECIMAL = /^\d{1,7}(\.\d{1,3})?$/;
const decimal = [
  Transform(toDecimal),
  IsOptional(),
  Matches(DECIMAL, {
    message:
      '$property must be a decimal number (3 digits at most after the point)',
  }),
];
const applyAll =
  (decorators: PropertyDecorator[]): PropertyDecorator =>
  (target, key) =>
    decorators.forEach((decorator) => decorator(target, key));

/**
 * Body of POST /delivery/:id/product and PUT /product/:id. On a creation the name, the price and the
 * unit are required (checked in the service); on a change a missing field keeps its value, `null`
 * clears a facultative one (ADR 0008, section 3).
 */
export class ProductRequestDto {
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  priceCents?: number;

  /** Any spelling: the back normalises it (T4). */
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  unit?: string;

  @applyAll(decimal)
  packageQuantity?: string | null;

  /** `null` = no limit. */
  @applyAll(decimal)
  quota?: string | null;

  /** Above 0 (checked in the service); « 0.5 » lets a buyer order half a unit. */
  @Transform(toDecimal)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(DECIMAL, {
    message:
      'quantum must be a decimal number (3 digits at most after the point)',
  })
  quantum?: string;

  /** In kg. Sent, it wins over the weight found in the unit (« 0,5 kg »). */
  @applyAll(decimal)
  unitWeight?: string | null;

  /** Rich text, cleaned before the length is checked (ADR 0008, section 9). */
  @Transform(richText)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(RICH_TEXT_MAX)
  description?: string;
}

/** Body of POST /delivery/:id/product/import: the products to copy, at least one, in the wanted order. */
export class ProductImportDto {
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_INT, { each: true })
  productIds: number[];
}

/** Body of POST /delivery/:id/product/order: every product of the delivery, in the wanted order. */
export class ProductOrderDto {
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_INT, { each: true })
  productIds: number[];
}

export interface ProductDto {
  id: number;
  name: string;
  priceCents: number;
  unit: string;
  /** « 0.500 »: text, 3 digits. */
  packageQuantity: string | null;
  quota: string | null;
  quantum: string;
  unitWeight: string | null;
  description: string;
  imageUrl: string | null;
  position: number;
  /** Quota minus what is ordered; `null` with no quota. */
  remaining: string | null;
}
