import { SetMetadata } from '@nestjs/common';
import type { MemberRole } from '../../../libs/enums/member.enum.js';

export const ROLES = 'roles';

/** Only these roles may run the query or mutation. Without it, every logged-in member may. */
export const Roles = (...roles: MemberRole[]) => SetMetadata(ROLES, roles);
