import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_INT } from '../../common/positive-int.pipe';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const toNumber = ({ value }: { value: unknown }) =>
  value === '' || value === undefined ? undefined : Number(value);

/** Body of PUT /message/:id (ADR 0008, section 5). The network of a message never changes. */
export class MessageUpdateDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  /** Plain text, no HTML. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  text: string;
}

/** Body of POST /message. `networkId: null` is a message to everybody (national admin only). */
export class MessageRequestDto extends MessageUpdateDto {
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  networkId: number | null;
}

/** Query of GET /message. */
export class MessageListQueryDto {
  /** Only the messages of this network, plus the messages to everybody. */
  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  networkId?: number;
}

export interface MessageDto {
  id: number;
  networkId: number | null;
  title: string;
  text: string;
  authorId: number | null;
  createdAt: string;
  updatedAt: string;
}
