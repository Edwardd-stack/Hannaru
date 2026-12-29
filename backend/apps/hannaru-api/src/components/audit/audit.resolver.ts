import { Args, Query, Resolver } from '@nestjs/graphql';
import { AuditLogsInquiry } from '../../libs/dto/audit/audit-log.input.js';
import { AuditLog } from '../../libs/dto/audit/audit-log.js';
import { MemberRole } from '../../libs/enums/member.enum.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AuditService } from './audit.service.js';

@Resolver(() => AuditLog)
export class AuditResolver {
	constructor(private readonly auditService: AuditService) {}

	@Roles(MemberRole.SITE_MANAGER, MemberRole.ADMIN)
	@Query(() => [AuditLog], { description: 'The commands of members at one site, newest first, 50 at a time' })
	public getAuditLogs(@AuthMember() member: MemberEntity, @Args('input') input: AuditLogsInquiry): Promise<AuditLog[]> {
		return this.auditService.getAuditLogs(member, input);
	}
}
