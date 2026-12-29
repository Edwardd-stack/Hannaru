import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogEntity } from '../../schemas/AuditLog.entity.js';
import { SiteModule } from '../site/site.module.js';
import { AuditInterceptor } from './audit.interceptor.js';
import { AuditResolver } from './audit.resolver.js';
import { AuditService } from './audit.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([AuditLogEntity]), SiteModule],
	providers: [AuditResolver, AuditService, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
	exports: [AuditService],
})
export class AuditModule {}
