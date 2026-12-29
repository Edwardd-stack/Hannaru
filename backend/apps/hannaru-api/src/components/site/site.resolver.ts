import { Query, Resolver } from '@nestjs/graphql';
import { Site } from '../../libs/dto/site/site.js';
import { SiteService } from './site.service.js';

@Resolver(() => Site)
export class SiteResolver {
	constructor(private readonly siteService: SiteService) {}

	@Query(() => [Site])
	public getSites(): Promise<Site[]> {
		return this.siteService.getSites();
	}
}
