import type { Request } from 'express';

export type GlobalRole = 'NONE' | 'REGIONAL_ADMIN' | 'NATIONAL_ADMIN';
export type MembershipRole =
  'BUYER' | 'CANDIDATE' | 'PRODUCER' | 'REFERENT' | 'REGULATOR';

/** The national admin behind a support session (ADR 0005, section 9). */
export interface Impersonator {
  id: number;
  firstName: string;
  lastName: string;
}

/** The account behind the session, read again from the database on every request. */
export interface AuthUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  globalRole: GlobalRole;
  mustChangePassword: boolean;
  /** Set only in a support session: the screen shows a banner. */
  impersonatedBy?: Impersonator | null;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
  sessionId?: string;
}

export interface RegionDto {
  id: number;
  code: string;
  name: string;
  open: boolean;
  openedAt: string | null;
}

export interface MembershipDto {
  networkId: number;
  networkName: string;
  roles: MembershipRole[];
  /** Sub-group of the membership (P02, ADR 0008). Required for a regulator: the check comes with the member routes (P08). */
  subgroupId: number | null;
  validFrom: string;
}

/** GET /auth/me and the answer of POST /auth/login (ADR 0005). Built field by field: no hash. */
export interface AuthMeDto extends AuthUser {
  regions: RegionDto[];
  memberships: MembershipDto[];
}
