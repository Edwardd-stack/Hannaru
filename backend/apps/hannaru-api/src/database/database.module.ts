import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberEntity } from '../schemas/Member.entity.js';
import { RobotEntity } from '../schemas/Robot.entity.js';
import { SiteEntity } from '../schemas/Site.entity.js';
import { SiteMemberEntity } from '../schemas/SiteMember.entity.js';
import { CreateSitesAndRobots1798560000000 } from './migrations/1798560000000-CreateSitesAndRobots.js';
import { CreateMembers1798563600000 } from './migrations/1798563600000-CreateMembers.js';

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
				entities: [SiteEntity, RobotEntity, MemberEntity, SiteMemberEntity],
				// The schema changes only through migrations, which run when the API starts.
				synchronize: false,
				migrations: [CreateSitesAndRobots1798560000000, CreateMembers1798563600000],
				migrationsRun: true,
			}),
		}),
	],
})
export class DatabaseModule {}
