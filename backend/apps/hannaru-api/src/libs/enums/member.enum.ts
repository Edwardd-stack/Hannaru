import { registerEnumType } from '@nestjs/graphql';

/** ADMIN works at every site, the others only at the sites they belong to. */
export enum MemberRole {
	OPERATOR = 'OPERATOR',
	SITE_MANAGER = 'SITE_MANAGER',
	ADMIN = 'ADMIN',
}
registerEnumType(MemberRole, { name: 'MemberRole' });

export enum MemberStatus {
	ACTIVE = 'ACTIVE',
	BLOCKED = 'BLOCKED',
}
