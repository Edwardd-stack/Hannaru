import { Field, ID, InputType } from '@nestjs/graphql';
import { IsUUID, Length } from 'class-validator';

@InputType()
export class MissionsInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;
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
