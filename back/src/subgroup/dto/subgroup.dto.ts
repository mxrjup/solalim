import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Body of POST /network/:id/subgroup and PUT /subgroup/:id (ADR 0008, section 1). */
export class SubgroupRequestDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}

export interface SubgroupDto {
  id: number;
  networkId: number;
  name: string;
}
