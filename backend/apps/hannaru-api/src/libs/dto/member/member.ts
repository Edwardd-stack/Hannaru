import { Field, ID, ObjectType } from '@nestjs/graphql';
import { MemberRole } from '../../enums/member.enum.js';

@ObjectType()
export class Member {
	@Field(() => ID)
	id: string;

	@Field(() => String)
	loginId: string;

	@Field(() => String)
	memberName: string;

	@Field(() => MemberRole)
	memberRole: MemberRole;
}
