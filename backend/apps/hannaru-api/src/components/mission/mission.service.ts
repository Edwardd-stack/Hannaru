import { ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, type FindOptionsWhere, In, QueryFailedError, Repository } from 'typeorm';
import type {
	AssignMissionInput,
	CancelMissionInput,
	MissionInput,
	MissionsInquiry,
} from '../../libs/dto/mission/mission.input.js';
import { MissionRefusal, MissionStatus } from '../../libs/enums/mission.enum.js';
import { RobotConnection } from '../../libs/enums/robot.enum.js';
import { MapAreaType } from '../../libs/enums/site.enum.js';
import { nodeNear } from '../../libs/road-map.js';
import type { VdaState } from '../../libs/types/vda5050.js';
import { MqttConnection } from '../../mqtt/mqtt.connection.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { MissionEntity, ROBOT_BUSY_INDEX } from '../../schemas/Mission.entity.js';
import { RobotEntity } from '../../schemas/Robot.entity.js';
import { SiteEntity } from '../../schemas/Site.entity.js';
import { SocketGateway } from '../../socket/socket.gateway.js';
import { SiteService } from '../site/site.service.js';
import { buildCancel, buildOrder, readProgress } from './mission.order.js';

const WITH_ROBOT = [MissionStatus.ASSIGNED, MissionStatus.ACCEPTED, MissionStatus.CANCELLING];
const OPEN = In([MissionStatus.PENDING, ...WITH_ROBOT]);

/** The robot refuses an order that does not start where it stands, so the nearest node must be this near. */
const NODE_REACH = 1; // metres

const refusal = (code: MissionRefusal, message: string): ConflictException => new ConflictException({ code, message });

@Injectable()
export class MissionService {
	private readonly logger = new Logger(MissionService.name);

	constructor(
		@InjectRepository(MissionEntity) private readonly missionRepository: Repository<MissionEntity>,
		private readonly siteService: SiteService,
		private readonly socketGateway: SocketGateway,
		private readonly mqttConnection: MqttConnection,
	) {}

	public async getMissions(member: MemberEntity, { siteId }: MissionsInquiry): Promise<MissionEntity[]> {
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		return this.missionRepository.find({ where: { siteId, missionStatus: OPEN }, order: { createdAt: 'ASC' } });
	}

	public async createMission(member: MemberEntity, input: MissionInput): Promise<MissionEntity> {
		const { siteId, pickup, dropoff } = input;
		const site = await this.siteService.findSite(member, siteId);
		if (!site) throw new ForbiddenException('No access to this site');

		const places = new Set(site.roadMap.nodes.map(({ id }) => id));
		const stations = site.mapAreas.flatMap(({ type, label }) =>
			type === MapAreaType.STACK && label && places.has(label) ? [label] : [],
		);
		if (pickup === dropoff || !stations.includes(pickup) || !stations.includes(dropoff)) {
			throw refusal(MissionRefusal.UNKNOWN_STATION, 'Pickup and dropoff must be two different stacks of the site');
		}
		const mission = await this.missionRepository.save(this.missionRepository.create({ siteId, pickup, dropoff }));
		this.socketGateway.sendMission(mission);
		return mission;
	}

	/**
	 * Chooses the robot for a waiting mission and sends it the order. All conditions stand in one UPDATE, and a unique
	 * index allows a robot one mission at a time. So of two simultaneous requests for the same mission or the same
	 * robot, one is refused. When the order cannot be sent, the transaction leaves the mission waiting.
	 */
	public async assignMission(member: MemberEntity, input: AssignMissionInput): Promise<MissionEntity> {
		const { missionId, robotId } = input;
		await this.checkAccess(member, missionId);
		const mission = await this.missionRepository.manager
			.transaction(async (manager) => {
				const assigned = await this.change(
					{ id: missionId, missionStatus: MissionStatus.PENDING },
					{ missionStatus: MissionStatus.ASSIGNED, robotId, assignedAt: new Date() },
					`EXISTS (SELECT 1 FROM "robots" r WHERE r."id" = :robotId AND r."siteId" = "missions"."siteId"
					 AND r."connection" = 'ONLINE')`,
					manager,
				);
				if (assigned) await this.sendOrder(manager, assigned);
				return assigned;
			})
			.catch((error: unknown) => {
				if (error instanceof QueryFailedError && error.driverError.constraint === ROBOT_BUSY_INDEX) {
					throw refusal(MissionRefusal.ROBOT_BUSY, 'The robot already has a mission');
				}
				throw error;
			});
		if (mission) {
			this.socketGateway.sendMission(mission);
			return mission;
		}
		const isPending = await this.missionRepository.existsBy({ id: missionId, missionStatus: MissionStatus.PENDING });
		throw isPending
			? refusal(MissionRefusal.ROBOT_UNAVAILABLE, 'The robot is not online at this site')
			: refusal(MissionRefusal.MISSION_NOT_PENDING, 'The mission is already assigned or closed');
	}

	/**
	 * Cancels a waiting mission at once. A robot with an order is asked to stop, and the mission is only CANCELLED when
	 * the robot reports that it has. A request can get lost, so it may be repeated while the mission is CANCELLING.
	 */
	public async cancelMission(member: MemberEntity, { missionId: id }: CancelMissionInput): Promise<MissionEntity> {
		await this.checkAccess(member, id);
		const mission =
			(await this.change({ id, missionStatus: MissionStatus.PENDING }, { missionStatus: MissionStatus.CANCELLED })) ??
			(await this.missionRepository.manager.transaction(async (manager) => {
				const where = { id, missionStatus: In(WITH_ROBOT) };
				const stopping = await this.change(where, { missionStatus: MissionStatus.CANCELLING }, undefined, manager);
				if (stopping) await this.sendCancel(manager, stopping);
				return stopping;
			}));
		if (!mission) throw refusal(MissionRefusal.MISSION_CLOSED, 'The mission is already closed');
		this.socketGateway.sendMission(mission);
		return mission;
	}

	/** Moves the mission of a robot on after a new report from it. */
	public async applyState(robot: RobotEntity, state: VdaState): Promise<void> {
		const mission = await this.missionRepository.findOneBy({ robotId: robot.id, missionStatus: In(WITH_ROBOT) });
		const progress = mission && readProgress(mission, state);
		if (!progress) return;
		const changed = await this.change({ id: mission.id, missionStatus: mission.missionStatus }, progress);
		if (changed) this.socketGateway.sendMission(changed);
	}

	private async sendOrder(manager: EntityManager, mission: MissionEntity): Promise<void> {
		const robot = await manager.findOneByOrFail(RobotEntity, { id: mission.robotId! });
		const site = await manager.findOneByOrFail(SiteEntity, { id: mission.siteId });
		const { x, y } = robot;
		const start = x === null || y === null ? undefined : nodeNear(site.roadMap, { x, y }, NODE_REACH);
		if (!start) throw refusal(MissionRefusal.ROBOT_OFF_ROAD, 'The robot does not stand at a node of the site map');
		const order = buildOrder(mission, site, start);
		if (!order) throw refusal(MissionRefusal.NO_ROUTE, 'No road leads to the stations');
		try {
			await this.mqttConnection.send(robot, 'order', order);
		} catch (error) {
			this.logger.error(`Order ${mission.id} was not sent: ${(error as Error).message}`);
			throw refusal(MissionRefusal.ORDER_NOT_SENT, 'The order could not be sent to the robot');
		}
	}

	private async sendCancel(manager: EntityManager, mission: MissionEntity): Promise<void> {
		const robot = await manager.findOneByOrFail(RobotEntity, { id: mission.robotId! });
		try {
			if (robot.connection !== RobotConnection.ONLINE) throw new Error('the robot is not online');
			await this.mqttConnection.send(robot, 'instantActions', buildCancel(mission));
		} catch (error) {
			this.logger.error(`Order ${mission.id} was not cancelled: ${(error as Error).message}`);
			throw refusal(MissionRefusal.CANCEL_NOT_SENT, 'The robot could not be asked to stop');
		}
	}

	/** One conditional UPDATE. Returns the changed mission, or null if nothing matched. */
	private async change(
		where: FindOptionsWhere<MissionEntity>,
		values: Partial<Pick<MissionEntity, 'missionStatus' | 'robotId' | 'assignedAt' | 'failureCode'>>,
		condition = 'TRUE',
		manager = this.missionRepository.manager,
	): Promise<MissionEntity | null> {
		const { raw } = await manager
			.createQueryBuilder()
			.update(MissionEntity)
			.set(values)
			.where(where)
			.andWhere(condition, values)
			.returning('*')
			.execute();
		return (raw as MissionEntity[])[0] ?? null;
	}

	private async checkAccess(member: MemberEntity, id: string): Promise<void> {
		const mission = await this.missionRepository.findOneBy({ id });
		if (!mission || !(await this.siteService.findSite(member, mission.siteId))) {
			throw new ForbiddenException('No access to this mission');
		}
	}
}
