import { Module } from '@nestjs/common';
import { SiteModule } from '../components/site/site.module.js';
import { SocketGateway } from './socket.gateway.js';

@Module({ imports: [SiteModule], providers: [SocketGateway], exports: [SocketGateway] })
export class SocketModule {}
