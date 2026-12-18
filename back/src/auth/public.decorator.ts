import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const ALLOW_PASSWORD_CHANGE = 'allowPasswordChange';
export const CHECKS_RIGHTS = 'checksRights';

/** Every route is closed by default (ADR 0005, section 1): a route without a session must say so. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Routes an account with a temporary password may still use. */
export const AllowPasswordChange = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE, true);

/** A write route whose service checks the rights of the account with PermissionService. */
export const ChecksRights = () => SetMetadata(CHECKS_RIGHTS, true);
