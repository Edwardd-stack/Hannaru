import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import {
	AssignMissionInput,
	CancelMissionInput,
	MissionHistoryInquiry,
	MissionInput,
	MissionsInquiry,
} from '../../libs/dto/mission/mission.input.js';
import { Mission, PastMission } from '../../libs/dto/mission/mission.js';
import { MemberRole } from '../../libs/enums/member.enum.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { MissionService } from './mission.service.js';

@Resolver(() => Mission)
export class MissionResolver {
	constructor(private readonly missionService: MissionService) {}

	@Query(() => [Mission], { description: 'Missions that are waiting or with a robot, oldest first' })
	public getMissions(@AuthMember() member: MemberEntity, @Args('input') input: MissionsInquiry): Promise<Mission[]> {
		return this.missionService.getMissions(member, input);
	}

	@Query(() => [PastMission], { description: 'Closed missions, newest first, 50 at a time' })
	public getMissionHistory(
		@AuthMember() member: MemberEntity,
		@Args('input') input: MissionHistoryInquiry,
	): Promise<PastMission[]> {
		return this.missionService.getMissionHistory(member, input);
	}

	@Mutation(() => Mission)
	public createMission(@AuthMember() member: MemberEntity, @Args('input') input: MissionInput): Promise<Mission> {
		return this.missionService.createMission(member, input);
	}

	@Mutation(() => Mission)
	public assignMission(@AuthMember() member: MemberEntity, @Args('input') input: AssignMissionInput): Promise<Mission> {
		return this.missionService.assignMission(member, input);
	}

	@Roles(MemberRole.SITE_MANAGER, MemberRole.ADMIN)
	@Mutation(() => Mission)
	public cancelMission(@AuthMember() member: MemberEntity, @Args('input') input: CancelMissionInput): Promise<Mission> {
		return this.missionService.cancelMission(member, input);
	}
}
