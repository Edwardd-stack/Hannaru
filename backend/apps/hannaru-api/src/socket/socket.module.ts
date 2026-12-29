import { Module } from '@nestjs/common';
import { AuthModule } from '../components/auth/auth.module.js';
import { SiteModule } from '../components/site/site.module.js';
import { SocketGateway } from './socket.gateway.js';

@Module({ imports: [AuthModule, SiteModule], providers: [SocketGateway], exports: [SocketGateway] })
export class SocketModule {}
