import type { AuthMeDto } from '../../auth/auth.types';

/** An account as the admin screens see it. Built field by field: never the hash. */
export interface UserDto extends AuthMeDto {
  phone: string | null;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** Not null = a temporary password is waiting to be changed. */
  temporaryPasswordExpiresAt: string | null;
}

export interface UserPageDto {
  items: UserDto[];
  total: number;
  pageSize: number;
}

export interface CreatedUserDto {
  user: UserDto;
  /** Sent this once only: never written to the journal or the logs. */
  temporaryPassword: string;
}
