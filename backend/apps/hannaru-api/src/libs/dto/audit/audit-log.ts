import { Field, GraphQLISODateTime, ID, ObjectType } from '@nestjs/graphql';
import { Member } from '../member/member.js';
import { Mission } from '../mission/mission.js';

@ObjectType({ description: 'What the member asked for, as it was sent' })
export class AuditInput {
	@Field(() => String, { nullable: true })
	missionId?: string;

	@Field(() => String, { nullable: true })
	robotId?: string;

	@Field(() => String, { nullable: true })
	alarmId?: string;

	@Field(() => String, { nullable: true })
	pickup?: string;

	@Field(() => String, { nullable: true })
	dropoff?: string;
}

@ObjectType()
export class AuditLog {
	@Field(() => ID)
	id: string;

	@Field(() => Member)
	member: Member;

	@Field(() => String, { description: 'The name of the mutation' })
	command: string;

	@Field(() => AuditInput)
	input: AuditInput;

	@Field(() => Mission, { nullable: true, description: 'The mission as it is now' })
	mission: Mission | null;

	@Field(() => String, { nullable: true, description: 'OK or the code of the refusal. Null: the end is not known' })
	result: string | null;

	@Field(() => GraphQLISODateTime)
	createdAt: Date;
}
