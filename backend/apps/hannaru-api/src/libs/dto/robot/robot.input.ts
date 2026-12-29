import { Field, ID, InputType } from '@nestjs/graphql';
import { IsUUID } from 'class-validator';

@InputType()
export class RobotsInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;
}
