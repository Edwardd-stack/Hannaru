import { Query, Resolver } from '@nestjs/graphql';
import { Site } from '../../libs/dto/site/site.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { SiteService } from './site.service.js';

@Resolver(() => Site)
export class SiteResolver {
	constructor(private readonly siteService: SiteService) {}

	@Query(() => [Site], { description: 'The sites this member may see' })
	public getSites(@AuthMember() member: MemberEntity): Promise<Site[]> {
		return this.siteService.getSites(member);
	}
}
