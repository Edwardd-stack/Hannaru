import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { IPublishPacket } from 'mqtt';
import { MissionService } from '../components/mission/mission.service.js';
import { RobotService } from '../components/robot/robot.service.js';
import { SocketGateway } from '../socket/socket.gateway.js';
import { MqttConnection } from './mqtt.connection.js';
import { parseMessage } from './vda5050.validator.js';

const TOPICS = { 'vda5050/v3/+/+/connection': { qos: 1 }, 'vda5050/v3/+/+/state': { qos: 0 } } as const;

/** Robots -> MQTT -> here -> PostgreSQL -> Socket.IO. */
@Injectable()
export class MqttService implements OnApplicationBootstrap {
	private readonly logger = new Logger(MqttService.name);

	constructor(
		private readonly connection: MqttConnection,
		private readonly robotService: RobotService,
		private readonly missionService: MissionService,
		private readonly socketGateway: SocketGateway,
	) {}

	public onApplicationBootstrap(): void {
		this.connection.listen(TOPICS, (packet) => this.handle(packet));
	}

	/** Never throws: one bad message must not stop the messages behind it. */
	private async handle(packet: IPublishPacket): Promise<void> {
		try {
			const message = parseMessage(packet.topic, packet.payload as Buffer);
			const robot =
				message.topic === 'state'
					? await this.robotService.applyState(message.body)
					: await this.robotService.applyConnection(message.body);
			if (!robot) return;
			this.socketGateway.sendRobot(robot);
			// Only after the check above, so a late or repeated state never moves a mission.
			if (message.topic === 'state') await this.missionService.applyState(robot, message.body);
		} catch (error) {
			this.logger.warn(`Ignored a message on ${packet.topic}: ${(error as Error).message}`);
		}
	}
}
