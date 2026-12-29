import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MissionEntity } from '../../schemas/Mission.entity.js';
import { SocketModule } from '../../socket/socket.module.js';
import { SiteModule } from '../site/site.module.js';
import { MissionResolver } from './mission.resolver.js';
import { MissionService } from './mission.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([MissionEntity]), SiteModule, SocketModule],
	providers: [MissionResolver, MissionService],
})
export class MissionModule {}
