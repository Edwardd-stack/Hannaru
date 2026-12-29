import { Module } from '@nestjs/common';
import { RobotModule } from './robot/robot.module.js';
import { SiteModule } from './site/site.module.js';

@Module({ imports: [SiteModule, RobotModule] })
export class ComponentsModule {}
