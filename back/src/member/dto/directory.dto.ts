import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import type { MembershipRole } from '../../auth/auth.types';

const toNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

/** Query of GET /network/:id/directory. A manager only; a member's own view ignores it. */
export class DirectoryQueryDto {
  /** Only the members of this sub-group (inventory G14, "vue par sous-groupe"). */
  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  subgroupId?: number;
}

export interface DirectoryEntryDto {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  active: boolean;
  roles: MembershipRole[];
  subgroupId: number | null;
  /** When a purchase of the account last changed in this network (managers only, `FULL`); null for none, and in the `MEMBER` view. */
  lastPurchaseAt: string | null;
}

/**
 * `FULL`: a manager sees every current member (G14). `MEMBER`: an ordinary member sees the
 * referents, the producers and the regulators of their own sub-group only (C14).
 */
export interface DirectoryDto {
  scope: 'FULL' | 'MEMBER';
  entries: DirectoryEntryDto[];
}
