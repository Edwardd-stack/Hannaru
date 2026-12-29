import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RobotEntity } from '../../schemas/Robot.entity.js';
import { RobotResolver } from './robot.resolver.js';
import { RobotService } from './robot.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([RobotEntity])],
	providers: [RobotResolver, RobotService],
	exports: [RobotService],
})
export class RobotModule {}
