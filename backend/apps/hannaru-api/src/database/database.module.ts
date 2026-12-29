import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlarmEntity } from '../schemas/Alarm.entity.js';
import { AuditLogEntity } from '../schemas/AuditLog.entity.js';
import { MemberEntity } from '../schemas/Member.entity.js';
import { MissionEntity } from '../schemas/Mission.entity.js';
import { MissionEventEntity } from '../schemas/MissionEvent.entity.js';
import { RobotEntity } from '../schemas/Robot.entity.js';
import { SiteEntity } from '../schemas/Site.entity.js';
import { SiteMemberEntity } from '../schemas/SiteMember.entity.js';
import { CreateSitesAndRobots1798560000000 } from './migrations/1798560000000-CreateSitesAndRobots.js';
import { CreateMembers1798563600000 } from './migrations/1798563600000-CreateMembers.js';
import { CreateMissions1798567200000 } from './migrations/1798567200000-CreateMissions.js';
import { SendOrders1798570800000 } from './migrations/1798570800000-SendOrders.js';
import { CancelOrders1798574400000 } from './migrations/1798574400000-CancelOrders.js';
import { CreateAlarms1798578000000 } from './migrations/1798578000000-CreateAlarms.js';
import { CreateAuditLogs1798581600000 } from './migrations/1798581600000-CreateAuditLogs.js';
import { CreateMissionEvents1798585200000 } from './migrations/1798585200000-CreateMissionEvents.js';

@Module({
	imports: [
		TypeOrmModule.forRootAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService) => ({
				type: 'postgres',
				host: config.getOrThrow<string>('POSTGRES_HOST'),
				port: Number(config.getOrThrow<string>('POSTGRES_PORT')),
				username: config.getOrThrow<string>('POSTGRES_USER'),
				password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
				database: config.getOrThrow<string>('POSTGRES_DB'),
				entities: [
					SiteEntity,
					RobotEntity,
					MemberEntity,
					SiteMemberEntity,
					MissionEntity,
					AlarmEntity,
					AuditLogEntity,
					MissionEventEntity,
				],
				// The schema changes only through migrations, which run when the API starts.
				synchronize: false,
				migrations: [
					CreateSitesAndRobots1798560000000,
					CreateMembers1798563600000,
					CreateMissions1798567200000,
					SendOrders1798570800000,
					CancelOrders1798574400000,
					CreateAlarms1798578000000,
					CreateAuditLogs1798581600000,
					CreateMissionEvents1798585200000,
				],
				migrationsRun: true,
			}),
		}),
	],
})
export class DatabaseModule {}
