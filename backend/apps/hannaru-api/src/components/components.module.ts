import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { MemberModule } from './member/member.module.js';
import { RobotModule } from './robot/robot.module.js';
import { SiteModule } from './site/site.module.js';

@Module({ imports: [AuthModule, MemberModule, SiteModule, RobotModule] })
export class ComponentsModule {}
