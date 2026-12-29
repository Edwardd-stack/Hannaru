import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RobotEntity } from '../schemas/Robot.entity.js';
import { SiteEntity } from '../schemas/Site.entity.js';
import { CreateSitesAndRobots1798560000000 } from './migrations/1798560000000-CreateSitesAndRobots.js';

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
				entities: [SiteEntity, RobotEntity],
				// The schema changes only through migrations, which run when the API starts.
				synchronize: false,
				migrations: [CreateSitesAndRobots1798560000000],
				migrationsRun: true,
			}),
		}),
	],
})
export class DatabaseModule {}
