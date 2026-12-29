import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SiteEntity } from '../../schemas/Site.entity.js';
import { SiteResolver } from './site.resolver.js';
import { SiteService } from './site.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([SiteEntity])],
	providers: [SiteResolver, SiteService],
	exports: [SiteService],
})
export class SiteModule {}
