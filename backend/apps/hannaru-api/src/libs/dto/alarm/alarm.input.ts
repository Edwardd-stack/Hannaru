import { Field, ID, InputType } from '@nestjs/graphql';
import { IsUUID } from 'class-validator';

@InputType()
export class AlarmsInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;
}

@InputType()
export class AcknowledgeAlarmInput {
	@IsUUID()
	@Field(() => ID)
	alarmId: string;
}
