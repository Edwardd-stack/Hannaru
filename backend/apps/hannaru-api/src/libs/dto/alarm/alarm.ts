import { Field, GraphQLISODateTime, ID, Int, ObjectType } from '@nestjs/graphql';
import { Mission } from '../mission/mission.js';

@ObjectType()
export class Alarm {
	@Field(() => ID)
	id: string;

	@Field(() => ID)
	siteId: string;

	@Field(() => String, { description: 'What happened: the failureCode of the mission' })
	alarmCode: string;

	@Field(() => Mission)
	mission: Mission;

	@Field(() => GraphQLISODateTime)
	createdAt: Date;

	@Field(() => GraphQLISODateTime, { nullable: true })
	acknowledgedAt: Date | null;

	@Field(() => Int, { description: 'Grows with every change' })
	version: number;
}
