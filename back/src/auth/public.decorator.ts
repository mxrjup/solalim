import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const ALLOW_PASSWORD_CHANGE = 'allowPasswordChange';

/** Every route is closed by default (ADR 0005, section 1): a route without a session must say so. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Routes a account with a temporary password may still use. */
export const AllowPasswordChange = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE, true);
