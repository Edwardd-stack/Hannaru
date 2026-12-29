import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, type IPublishPacket, type ISubscriptionMap, type MqttClient } from 'mqtt';
import type { VdaHeader } from '../libs/types/vda5050.js';
import { checkCommand, VDA_VERSION, type VdaCommands } from './vda5050.validator.js';

/** The one connection to the broker. Its own module, so that missions can send without knowing who listens. */
@Injectable()
export class MqttConnection implements OnApplicationShutdown {
	private readonly logger = new Logger(MqttConnection.name);
	private client?: MqttClient;
	private connectedAt = Infinity;
	/** VDA 5050 counts messages per robot and topic. */
	private readonly headerIds = new Map<string, number>();

	constructor(private readonly config: ConfigService) {}

	/** Does not wait for the broker: without it the API still starts and serves the saved data. */
	public listen(topics: ISubscriptionMap, handle: (packet: IPublishPacket) => Promise<void>): void {
		// Without a connection a message is refused, not kept: a robot must never get an old order later.
		const client = connect(this.config.getOrThrow<string>('MQTT_URL'), { queueQoSZero: false });
		// mqtt.js hands over the next message only after `done`, so messages are saved in the order they arrive.
		client.handleMessage = (packet, done) => {
			void handle(packet).then(() => done());
		};
		client.on('connect', () => {
			this.logger.log('Connected to the MQTT broker');
			this.connectedAt = Date.now();
			client.subscribe(topics, (error) => {
				if (error) this.logger.error(`Subscription failed: ${error.message}`);
			});
		});
		client.on('offline', () => this.logger.warn('No connection to the MQTT broker, trying again'));
		client.on('error', (error) => this.logger.error(error.message));
		this.client = client;
	}

	public get isConnected(): boolean {
		return this.client?.connected ?? false;
	}

	/** For how long we have been able to hear the robots, in seconds. Before that, their silence means nothing. */
	public get listeningSeconds(): number {
		return this.isConnected ? (Date.now() - this.connectedAt) / 1000 : 0;
	}

	/** Sends a robot a command. Throws when it did not leave. That it left does not mean that the robot got it. */
	public async send<T extends keyof VdaCommands>(
		{ manufacturer, serialNumber }: { manufacturer: string; serialNumber: string },
		name: T,
		body: VdaCommands[T],
	): Promise<void> {
		const topic = `vda5050/v3/${manufacturer}/${serialNumber}/${name}`;
		const headerId = this.headerIds.get(topic) ?? 0;
		this.headerIds.set(topic, headerId + 1);
		const timestamp = new Date().toISOString();
		const message: VdaHeader & VdaCommands[T] = {
			headerId,
			timestamp,
			version: VDA_VERSION,
			manufacturer,
			serialNumber,
			...body,
		};
		checkCommand(name, message);
		if (!this.client || !this.isConnected) throw new Error('No connection to the MQTT broker');
		await this.client.publishAsync(topic, JSON.stringify(message), { qos: 0 });
	}

	public async onApplicationShutdown(): Promise<void> {
		await this.client?.endAsync();
	}
}
