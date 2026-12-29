import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlarmEntity } from '../../schemas/Alarm.entity.js';
import { SocketModule } from '../../socket/socket.module.js';
import { SiteModule } from '../site/site.module.js';
import { AlarmResolver } from './alarm.resolver.js';
import { AlarmService } from './alarm.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([AlarmEntity]), SiteModule, SocketModule],
	providers: [AlarmResolver, AlarmService],
})
export class AlarmModule {}
