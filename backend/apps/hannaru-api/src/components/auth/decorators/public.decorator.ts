import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Opens one query or mutation to visitors without a login. Everything else is closed. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
