import { Field, ID, InputType } from '@nestjs/graphql';
import { IsOptional, IsUUID, Matches } from 'class-validator';

@InputType()
export class AuditLogsInquiry {
	@IsUUID()
	@Field(() => ID)
	siteId: string;

	@IsOptional()
	@Matches(/^\d{1,18}$/)
	@Field(() => ID, { nullable: true, description: 'Only records older than this one' })
	before?: string;
}
