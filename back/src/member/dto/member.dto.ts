import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { MembershipRole } from '../../auth/auth.types';

/**
 * Body of PUT /network/:id/member/:userId (ADR 0008, section 1). Each field is optional: what is
 * missing keeps its current value. `subgroupId: null` leaves the sub-group.
 */
export class MemberRequestDto {
  @IsOptional()
  @IsBoolean()
  isBuyer?: boolean;

  @IsOptional()
  @IsBoolean()
  isCandidate?: boolean;

  @IsOptional()
  @IsBoolean()
  isProducer?: boolean;

  @IsOptional()
  @IsBoolean()
  isReferent?: boolean;

  @IsOptional()
  @IsBoolean()
  isRegulator?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  subgroupId?: number | null;
}

/** One line of GET /network/:id/member. */
export interface MemberDto {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  active: boolean;
  roles: MembershipRole[];
  subgroupId: number | null;
  /** Empty `roles` and `null`: the account has no current membership in the network. */
  validFrom: string | null;
}
