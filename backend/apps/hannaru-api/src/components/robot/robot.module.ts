import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RobotEntity } from '../../schemas/Robot.entity.js';
import { SiteModule } from '../site/site.module.js';
import { RobotResolver } from './robot.resolver.js';
import { RobotService } from './robot.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([RobotEntity]), SiteModule],
	providers: [RobotResolver, RobotService],
	exports: [RobotService],
})
export class RobotModule {}
