import type { MemberRole } from '../../enums/member.enum';

export interface Member {
	id: string;
	loginId: string;
	memberName: string;
	memberRole: MemberRole;
}

export interface LoginInput {
	loginId: string;
	memberPassword: string;
}
