import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberEntity } from '../../schemas/Member.entity.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthService, TOKEN_SECONDS } from './auth.service.js';
import { AuthGuard } from './guards/auth.guard.js';
import { LoginLimit } from './login-limit.js';

@Module({
	imports: [
		AuditModule,
		TypeOrmModule.forFeature([MemberEntity]),
		JwtModule.registerAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService) => ({
				secret: config.getOrThrow<string>('JWT_SECRET'),
				signOptions: { algorithm: 'HS256', expiresIn: TOKEN_SECONDS },
				verifyOptions: { algorithms: ['HS256'] },
			}),
		}),
	],
	providers: [AuthService, LoginLimit, { provide: APP_GUARD, useClass: AuthGuard }],
	exports: [AuthService],
})
export class AuthModule {}
