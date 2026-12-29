import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import { SiteService } from '../components/site/site.service.js';
import type { RobotEntity } from '../schemas/Robot.entity.js';

const roomOf = (siteId: string): string => `site:${siteId}`;

/** Live data for the browser. There is one room per site, so a client only receives the site it opened. */
@WebSocketGateway()
export class SocketGateway {
	@WebSocketServer()
	private readonly server: Server;

	constructor(private readonly siteService: SiteService) {}

	// Stage 1a adds login; from then on this must also check that the member belongs to the site.
	@SubscribeMessage('joinSite')
	public async joinSite(@ConnectedSocket() client: Socket, @MessageBody() siteId: unknown): Promise<{ ok: boolean }> {
		if (!isUUID(siteId) || !(await this.siteService.exists(siteId as string))) return { ok: false };
		const room = roomOf(siteId as string);
		for (const other of client.rooms) if (other !== client.id && other !== room) await client.leave(other);
		await client.join(room);
		return { ok: true };
	}

	public sendRobot(robot: RobotEntity): void {
		this.server.to(roomOf(robot.siteId)).emit('robotUpdated', robot);
	}
}
