import { Module } from '@nestjs/common';
import { AlarmModule } from './alarm/alarm.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { MemberModule } from './member/member.module.js';
import { MissionModule } from './mission/mission.module.js';
import { RobotModule } from './robot/robot.module.js';
import { SiteModule } from './site/site.module.js';

@Module({ imports: [AuthModule, MemberModule, SiteModule, RobotModule, MissionModule, AlarmModule, AuditModule] })
export class ComponentsModule {}
