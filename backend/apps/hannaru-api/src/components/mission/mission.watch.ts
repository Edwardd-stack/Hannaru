import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { MissionService } from './mission.service.js';

const PERIOD_MS = 1000;

/** Looks every second for missions whose robot has been silent for too long. Silence itself sends no message. */
@Injectable()
export class MissionWatch implements OnApplicationBootstrap, OnApplicationShutdown {
	private readonly logger = new Logger(MissionWatch.name);
	private timer?: NodeJS.Timeout;
	private running?: Promise<void>;

	constructor(private readonly missionService: MissionService) {}

	public onApplicationBootstrap(): void {
		this.timer = setInterval(() => {
			this.running ??= this.look().finally(() => (this.running = undefined));
		}, PERIOD_MS);
	}

	public async onApplicationShutdown(): Promise<void> {
		clearInterval(this.timer);
		await this.running;
	}

	private async look(): Promise<void> {
		try {
			await this.missionService.failSilentMissions();
		} catch (error) {
			this.logger.error(`The check for silent robots failed: ${(error as Error).message}`);
		}
	}
}
