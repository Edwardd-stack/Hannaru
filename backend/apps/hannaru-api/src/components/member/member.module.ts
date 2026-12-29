import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MemberResolver } from './member.resolver.js';

@Module({ imports: [AuthModule], providers: [MemberResolver] })
export class MemberModule {}
