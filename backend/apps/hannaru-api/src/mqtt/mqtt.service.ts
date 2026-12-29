import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, type IPublishPacket, type MqttClient } from 'mqtt';
import { RobotService } from '../components/robot/robot.service.js';
import { SocketGateway } from '../socket/socket.gateway.js';
import { parseMessage } from './vda5050.validator.js';

const TOPICS = { 'vda5050/v3/+/+/connection': { qos: 1 }, 'vda5050/v3/+/+/state': { qos: 0 } } as const;

/** Robots -> MQTT -> here -> PostgreSQL -> Socket.IO. */
@Injectable()
export class MqttService implements OnApplicationBootstrap, OnApplicationShutdown {
	private readonly logger = new Logger(MqttService.name);
	private client: MqttClient;

	constructor(
		private readonly config: ConfigService,
		private readonly robotService: RobotService,
		private readonly socketGateway: SocketGateway,
	) {}

	/** Does not wait for the broker: without it the API still starts and serves the saved data. */
	public onApplicationBootstrap(): void {
		this.client = connect(this.config.getOrThrow<string>('MQTT_URL'));
		// mqtt.js hands over the next message only after `done`, so messages are saved in the order they arrive.
		this.client.handleMessage = (packet, done) => {
			void this.handle(packet).then(() => done());
		};
		this.client.on('connect', () => {
			this.logger.log('Connected to the MQTT broker');
			this.client.subscribe(TOPICS, (error) => {
				if (error) this.logger.error(`Subscription failed: ${error.message}`);
			});
		});
		this.client.on('offline', () => this.logger.warn('No connection to the MQTT broker, trying again'));
		this.client.on('error', (error) => this.logger.error(error.message));
	}

	public async onApplicationShutdown(): Promise<void> {
		await this.client?.endAsync();
	}

	/** Never throws: one bad message must not stop the messages behind it. */
	private async handle(packet: IPublishPacket): Promise<void> {
		try {
			const message = parseMessage(packet.topic, packet.payload as Buffer);
			const robot =
				message.topic === 'state'
					? await this.robotService.applyState(message.body)
					: await this.robotService.applyConnection(message.body);
			if (robot) this.socketGateway.sendRobot(robot);
		} catch (error) {
			this.logger.warn(`Ignored a message on ${packet.topic}: ${(error as Error).message}`);
		}
	}
}
