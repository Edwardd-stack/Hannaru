import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AcknowledgeAlarmInput, AlarmsInquiry } from '../../libs/dto/alarm/alarm.input.js';
import { Alarm } from '../../libs/dto/alarm/alarm.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { AlarmService } from './alarm.service.js';

@Resolver(() => Alarm)
export class AlarmResolver {
	constructor(private readonly alarmService: AlarmService) {}

	@Query(() => [Alarm], { description: 'Alarms that nobody has acknowledged yet, oldest first' })
	public getAlarms(@AuthMember() member: MemberEntity, @Args('input') input: AlarmsInquiry): Promise<Alarm[]> {
		return this.alarmService.getAlarms(member, input);
	}

	@Mutation(() => Alarm)
	public acknowledgeAlarm(
		@AuthMember() member: MemberEntity,
		@Args('input') input: AcknowledgeAlarmInput,
	): Promise<Alarm> {
		return this.alarmService.acknowledgeAlarm(member, input);
	}
}
