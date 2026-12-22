import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_INT } from '../../common/positive-int.pipe';
import type { ProductDto } from './product.dto';

/** « 0,5 » and 0.5 both give « 0.5 » (quantities travel as text, ADR 0008, section 3). */
const toDecimal = ({ value }: { value: unknown }) =>
  typeof value === 'number'
    ? String(value)
    : typeof value === 'string'
      ? value.trim().replace(',', '.')
      : value;

/** One wanted quantity. `0` removes the purchase. */
export class PurchaseItemDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  productId: number;

  @Transform(toDecimal)
  @Matches(/^\d{1,7}(\.\d{1,3})?$/, {
    message:
      '$property must be a decimal number (3 digits at most after the point)',
  })
  quantity: string;
}

/** Body of PUT /delivery/:id/purchase/me and PUT /delivery/:id/purchase/:userId. */
export class PurchaseRequestDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((item: PurchaseItemDto | null) => item?.productId, {
    message: 'items must name each product once',
  })
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];
}

/** Query of GET /delivery/:id/purchase. */
export class PurchaseGridQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  subgroupId?: number;
}

/** Query of the Excel and PDF exports: the same as the grid, and `empty=true` keeps the products and buyers with no purchase. */
export class ExportQueryDto extends PurchaseGridQueryDto {
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsOptional()
  @IsBoolean()
  empty?: boolean;
}

/** What one member ordered of one product. */
export interface MyPurchaseDto {
  productId: number;
  /** « 2.500 »: text, 3 digits. */
  quantity: string;
  /** The quantity asked was reduced to what the quota allows (first come, first served). */
  adjusted: boolean;
}

export interface PurchaseUserDto {
  id: number;
  firstName: string;
  lastName: string;
  subgroupId: number | null;
}

/** The grid « products × members » of one delivery (G9). Only the cells with a purchase are listed. */
export interface PurchaseGridDto {
  users: PurchaseUserDto[];
  products: ProductDto[];
  quantities: { userId: number; productId: number; quantity: string }[];
}
