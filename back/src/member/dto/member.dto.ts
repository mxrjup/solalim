import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import type { MembershipRole } from '../../auth/auth.types';

/**
 * Body of PUT /network/:id/member/:userId (ADR 0008, section 1). Each field is optional: what is
 * missing keeps its current value. `subgroupId: null` leaves the sub-group.
 */
export class MemberRequestDto {
  // Absent keeps the value; `null` is refused (it would look like "remove the role" and change nothing).
  @ValidateIf((o: MemberRequestDto) => o.isBuyer !== undefined)
  @IsBoolean()
  isBuyer?: boolean;

  // Absent keeps the value; `null` is refused (it would look like "remove the role" and change nothing).
  @ValidateIf((o: MemberRequestDto) => o.isCandidate !== undefined)
  @IsBoolean()
  isCandidate?: boolean;

  // Absent keeps the value; `null` is refused (it would look like "remove the role" and change nothing).
  @ValidateIf((o: MemberRequestDto) => o.isProducer !== undefined)
  @IsBoolean()
  isProducer?: boolean;

  // Absent keeps the value; `null` is refused (it would look like "remove the role" and change nothing).
  @ValidateIf((o: MemberRequestDto) => o.isReferent !== undefined)
  @IsBoolean()
  isReferent?: boolean;

  // Absent keeps the value; `null` is refused (it would look like "remove the role" and change nothing).
  @ValidateIf((o: MemberRequestDto) => o.isRegulator !== undefined)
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
