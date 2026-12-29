import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, Repository } from 'typeorm';
import { MemberRole } from '../../libs/enums/member.enum.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { SiteEntity } from '../../schemas/Site.entity.js';

/** The one rule for who may see which site. */
const sitesOf = ({ id, memberRole }: MemberEntity): FindOptionsWhere<SiteEntity> =>
	memberRole === MemberRole.ADMIN ? {} : { siteMembers: { memberId: id } };

@Injectable()
export class SiteService {
	constructor(@InjectRepository(SiteEntity) private readonly siteRepository: Repository<SiteEntity>) {}

	public getSites(member: MemberEntity): Promise<SiteEntity[]> {
		return this.siteRepository.find({ where: sitesOf(member), order: { siteCode: 'ASC' } });
	}

	/** Also false for a site that does not exist, so the answer does not tell the two apart. */
	public canAccess(member: MemberEntity, siteId: string): Promise<boolean> {
		return this.siteRepository.existsBy({ ...sitesOf(member), id: siteId });
	}
}
