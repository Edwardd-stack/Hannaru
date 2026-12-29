import { Field, GraphQLISODateTime, ID, Int, ObjectType } from '@nestjs/graphql';
import { MissionStatus } from '../../enums/mission.enum.js';

@ObjectType()
export class Mission {
	@Field(() => ID)
	id: string;

	@Field(() => ID)
	siteId: string;

	@Field(() => String, { description: 'Label of a STACK area' })
	pickup: string;

	@Field(() => String, { description: 'Label of a STACK area' })
	dropoff: string;

	@Field(() => MissionStatus)
	missionStatus: MissionStatus;

	@Field(() => ID, { nullable: true })
	robotId: string | null;

	@Field(() => String, { nullable: true, description: 'Why the mission FAILED' })
	failureCode: string | null;

	@Field(() => GraphQLISODateTime)
	createdAt: Date;

	@Field(() => Int, { description: 'Grows with every change' })
	version: number;
}

@ObjectType()
export class MissionEvent {
	@Field(() => ID)
	id: string;

	@Field(() => MissionStatus)
	missionStatus: MissionStatus;

	@Field(() => GraphQLISODateTime, { description: 'When the mission reached this status' })
	createdAt: Date;
}

@ObjectType()
export class PastMission extends Mission {
	@Field(() => [MissionEvent], { description: 'Every status that the mission reached, oldest first' })
	events: MissionEvent[];
}
