import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DeliveryState } from '../../../generated/prisma/client';
import { MAX_INT } from '../../common/positive-int.pipe';
import { RICH_TEXT_MAX, richText } from '../../common/rich-text';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const toNumber = ({ value }: { value: unknown }) =>
  value === '' || value === undefined ? undefined : Number(value);

const STATES = Object.values(DeliveryState);

/** A calendar date without time, as the contract writes it: AAAA-MM-JJ (years 1900 to 2099). */
const dateOnly = [
  IsISO8601({ strict: true }),
  Matches(/^(19|20)\d{2}-\d{2}-\d{2}$/),
];
const applyAll =
  (decorators: PropertyDecorator[]): PropertyDecorator =>
  (target, key) =>
    decorators.forEach((decorator) => decorator(target, key));

/** Body of POST /network/:id/delivery and PUT /delivery/:id. Every field is facultative (ADR 0008, section 2). */
export class DeliveryRequestDto {
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  /** `null` removes the linked producer (a manager only). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  producerId?: number | null;

  /** `null` clears the date. */
  @IsOptional()
  @applyAll(dateOnly)
  freezeDate?: string | null;

  @IsOptional()
  @applyAll(dateOnly)
  distributionDate?: string | null;

  /** Rich text, cleaned before the length is checked (ADR 0008, section 9). */
  @Transform(richText)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(RICH_TEXT_MAX)
  description?: string;
}

/** Body of POST /network/:id/delivery: the same fields, and `copyFromId` (P12). */
export class DeliveryCreateDto extends DeliveryRequestDto {
  /** A delivery to copy: name, description and products (without quota). What the request sends wins. */
  // Not @IsOptional: it lets null through, and there is nothing to copy from null.
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  copyFromId?: number;
}

/** Body of POST /delivery/:id/state. */
export class DeliveryStateDto {
  @IsIn(STATES)
  state: DeliveryState;
}

/** Query of GET /network/:id/delivery: `state=OPEN,ADMINS`, `scope=mine` and the page (from 1). */
export class DeliveryListQueryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsOptional()
  @ArrayMaxSize(STATES.length)
  @ArrayUnique()
  @IsIn(STATES, { each: true })
  state?: DeliveryState[];

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Math.floor(MAX_INT / 10))
  page?: number;

  /** `mine`: only the deliveries linked to the caller (P1). */
  @IsOptional()
  @IsIn(['mine'])
  scope?: 'mine';
}

export interface DeliveryDto {
  id: number;
  networkId: number;
  name: string;
  state: DeliveryState;
  producer: { id: number; firstName: string; lastName: string } | null;
  /** Cleaned HTML. */
  description: string;
  /** AAAA-MM-JJ. */
  freezeDate: string | null;
  distributionDate: string | null;
  /** The purchases of the delivery (a delivery with some is not deleted). */
  purchaseCount: number;
}

export interface DeliveryPageDto {
  items: DeliveryDto[];
  total: number;
  pageSize: number;
}
