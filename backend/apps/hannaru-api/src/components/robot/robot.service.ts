import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { RobotsInquiry } from '../../libs/dto/robot/robot.input.js';
import { RobotConnection } from '../../libs/enums/robot.enum.js';
import type { VdaConnection, VdaState } from '../../libs/types/vda5050.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { RobotEntity } from '../../schemas/Robot.entity.js';
import { SiteService } from '../site/site.service.js';

/** A robot clock may run ahead a little. Further ahead, its messages would block all correct ones after it. */
const MAX_CLOCK_AHEAD_MS = 60_000;

@Injectable()
export class RobotService {
	constructor(
		@InjectRepository(RobotEntity) private readonly robotRepository: Repository<RobotEntity>,
		private readonly siteService: SiteService,
	) {}

	public async getRobots(member: MemberEntity, { siteId }: RobotsInquiry): Promise<RobotEntity[]> {
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		return this.robotRepository.find({ where: { siteId }, order: { serialNumber: 'ASC' } });
	}

	/**
	 * Saves a state message and returns the robot, or null when nothing changed: the robot is not registered, or
	 * the message is a duplicate or older than the saved one. The database compares the times inside one UPDATE,
	 * so the rule also holds when two messages arrive at the same moment.
	 */
	public async applyState(message: VdaState): Promise<RobotEntity | null> {
		const stateAt = new Date(message.timestamp);
		if (stateAt.getTime() > Date.now() + MAX_CLOCK_AHEAD_MS) return null;

		const { mobileRobotPosition: position, powerSupply } = message;
		const { affected } = await this.robotRepository
			.createQueryBuilder()
			.update()
			.set({
				...(position?.localized && { x: position.x, y: position.y, theta: position.theta }),
				battery: powerSupply.stateOfCharge,
				charging: powerSupply.charging,
				driving: message.driving,
				stateAt,
				reportedAt: () => 'now()',
			})
			.where({ manufacturer: message.manufacturer, serialNumber: message.serialNumber })
			.andWhere('("stateAt" IS NULL OR "stateAt" < :stateAt)', { stateAt })
			.execute();
		return affected ? this.findByMessage(message) : null;
	}

	/**
	 * Connection messages have no usable order in time: the last will carries the time when the robot connected,
	 * not when it was lost. The broker keeps their order, so the newest one to arrive is the valid one.
	 */
	public async applyConnection(message: VdaConnection): Promise<RobotEntity | null> {
		const { manufacturer, serialNumber } = message;
		const connection = RobotConnection[message.connectionState];
		const { affected } = await this.robotRepository.update({ manufacturer, serialNumber }, { connection });
		return affected ? this.findByMessage(message) : null;
	}

	private findByMessage({ manufacturer, serialNumber }: VdaState | VdaConnection): Promise<RobotEntity | null> {
		return this.robotRepository.findOneBy({ manufacturer, serialNumber });
	}
}
