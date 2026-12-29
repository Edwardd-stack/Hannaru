import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteEntity } from '../../schemas/Site.entity.js';

@Injectable()
export class SiteService {
	constructor(@InjectRepository(SiteEntity) private readonly siteRepository: Repository<SiteEntity>) {}

	public getSites(): Promise<SiteEntity[]> {
		return this.siteRepository.find({ order: { siteCode: 'ASC' } });
	}

	public exists(id: string): Promise<boolean> {
		return this.siteRepository.existsBy({ id });
	}
}
