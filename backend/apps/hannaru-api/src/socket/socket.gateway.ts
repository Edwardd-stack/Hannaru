import {
	ConnectedSocket,
	MessageBody,
	type OnGatewayInit,
	SubscribeMessage,
	WebSocketGateway,
	WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../components/auth/auth.service.js';
import { SiteService } from '../components/site/site.service.js';
import type { AlarmEntity } from '../schemas/Alarm.entity.js';
import type { MissionEntity } from '../schemas/Mission.entity.js';
import type { RobotEntity } from '../schemas/Robot.entity.js';

const roomOf = (siteId: string): string => `site:${siteId}`;

/** Live data for the browser. There is one room per site, so a client only receives the site it opened. */
@WebSocketGateway()
export class SocketGateway implements OnGatewayInit<Server> {
	@WebSocketServer()
	private readonly server: Server;

	constructor(
		private readonly authService: AuthService,
		private readonly siteService: SiteService,
	) {}

	public afterInit(server: Server): void {
		server.use((client, next) => {
			void this.admit(client).then(next);
		});
	}

	@SubscribeMessage('joinSite')
	public async joinSite(@ConnectedSocket() client: Socket, @MessageBody() siteId: unknown): Promise<{ ok: boolean }> {
		// Asked again, because the role or status may have changed since the connection was opened.
		const session = await this.authService.authenticate(client.handshake.headers.cookie);
		if (!session || !isUUID(siteId) || !(await this.siteService.findSite(session.member, siteId as string))) {
			return { ok: false };
		}
		const room = roomOf(siteId as string);
		for (const other of client.rooms) if (other !== client.id && other !== room) await client.leave(other);
		await client.join(room);
		return { ok: true };
	}

	public sendRobot(robot: RobotEntity): void {
		this.server.to(roomOf(robot.siteId)).emit('robotUpdated', robot);
	}

	public sendMission(mission: MissionEntity): void {
		this.server.to(roomOf(mission.siteId)).emit('missionUpdated', mission);
	}

	public sendAlarm(alarm: AlarmEntity): void {
		this.server.to(roomOf(alarm.siteId)).emit('alarmUpdated', alarm);
	}

	/** Lets a logged-in member connect until the login expires. Returns the reason when it does not. */
	private async admit(client: Socket): Promise<Error | undefined> {
		try {
			const session = await this.authService.authenticate(client.handshake.headers.cookie);
			if (!session) return new Error('UNAUTHENTICATED');
			const timer = setTimeout(() => client.disconnect(true), session.expiresAt.getTime() - Date.now());
			client.once('disconnect', () => clearTimeout(timer));
			return undefined;
		} catch {
			return new Error('UNAVAILABLE');
		}
	}
}
