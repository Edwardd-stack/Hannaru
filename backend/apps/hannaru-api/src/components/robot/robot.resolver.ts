import { Args, Query, Resolver } from '@nestjs/graphql';
import { RobotsInquiry } from '../../libs/dto/robot/robot.input.js';
import { Robot } from '../../libs/dto/robot/robot.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { RobotService } from './robot.service.js';

@Resolver(() => Robot)
export class RobotResolver {
	constructor(private readonly robotService: RobotService) {}

	@Query(() => [Robot])
	public getRobots(@AuthMember() member: MemberEntity, @Args('input') input: RobotsInquiry): Promise<Robot[]> {
		return this.robotService.getRobots(member, input);
	}
}
