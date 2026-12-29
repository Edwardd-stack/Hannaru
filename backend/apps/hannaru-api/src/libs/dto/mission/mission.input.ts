import { Field, GraphQLISODateTime, ID, InputType } from '@nestjs/graphql';
import { IsDate, IsIn, IsOptional, IsUUID, Length } from 'class-validator';
import { CLOSED_STATUSES, MissionStatus } from '../../enums/mission.enum.js';

@InputType()
export class MissionsInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;
}

@InputType()
export class MissionHistoryInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;

	@IsOptional()
	@IsIn(CLOSED_STATUSES)
	@Field(() => MissionStatus, { nullable: true, description: 'COMPLETED, FAILED or CANCELLED' })
	missionStatus?: MissionStatus;

	@IsOptional()
	@IsUUID()
	@Field(() => ID, { nullable: true })
	robotId?: string;

	@IsOptional()
	@IsDate()
	@Field(() => GraphQLISODateTime, { nullable: true, description: 'Only missions created at this time or later' })
	from?: Date;

	@IsOptional()
	@IsDate()
	@Field(() => GraphQLISODateTime, { nullable: true, description: 'Only missions created before this time' })
	to?: Date;

	@IsOptional()
	@IsUUID()
	@Field(() => ID, { nullable: true, description: 'Only missions that come after this one in the list' })
	before?: string;
}

@InputType()
export class MissionInput {
	@IsUUID()
	@Field(() => ID)
	siteId: string;

	@Length(1, 50)
	@Field(() => String)
	pickup: string;

	@Length(1, 50)
	@Field(() => String)
	dropoff: string;
}

@InputType()
export class AssignMissionInput {
	@IsUUID()
	@Field(() => ID)
	missionId: string;

	@IsUUID()
	@Field(() => ID)
	robotId: string;
}

@InputType()
export class CancelMissionInput {
	@IsUUID()
	@Field(() => ID)
	missionId: string;
}
