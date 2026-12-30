import { ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { type EntityManager, type FindOptionsWhere, In, QueryFailedError, Repository } from 'typeorm';
import type {
	AssignMissionInput,
	CancelMissionInput,
	MissionHistoryInquiry,
	MissionInput,
	MissionsInquiry,
} from '../../libs/dto/mission/mission.input.js';
import type { PastMission } from '../../libs/dto/mission/mission.js';
import { CLOSED_STATUSES, MissionFailure, MissionRefusal, MissionStatus } from '../../libs/enums/mission.enum.js';
import { MapAreaType } from '../../libs/enums/site.enum.js';
import { nodeNear } from '../../libs/road-map.js';
import type { VdaState } from '../../libs/types/vda5050.js';
import { MqttConnection } from '../../mqtt/mqtt.connection.js';
import { AlarmEntity } from '../../schemas/Alarm.entity.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { MissionEntity, ROBOT_BUSY_INDEX } from '../../schemas/Mission.entity.js';
import { MissionEventEntity } from '../../schemas/MissionEvent.entity.js';
import { RobotEntity } from '../../schemas/Robot.entity.js';
import { SiteEntity } from '../../schemas/Site.entity.js';
import { SocketGateway } from '../../socket/socket.gateway.js';
import { SiteService } from '../site/site.service.js';
import { buildCancel, buildOrder, findCancel, type Progress, readProgress } from './mission.order.js';

const ROBOT_STATUSES = [MissionStatus.ASSIGNED, MissionStatus.ACCEPTED, MissionStatus.CANCELLING];
const WITH_ROBOT = In(ROBOT_STATUSES);
const OPEN = In([MissionStatus.PENDING, ...ROBOT_STATUSES]);

/** How many missions of the history are returned at once. */
const PAGE = 50;

/** No site plans this far ahead. Keeps one member from filling the page and the database. */
const MAX_WAITING = 200;

/** The robot refuses an order that does not start where it stands, so the nearest node must be this near. */
const NODE_REACH = 1; // metres

/** A robot answers an order with its next state, at once. */
const ACCEPT_SECONDS = 10;

/** VDA 5050 asks for a state at least every 30 seconds, so by then two are missing. */
const SILENCE_SECONDS = 60;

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

	/** Closed missions with every status they reached, the newest mission first. */
	public async getMissionHistory(member: MemberEntity, input: MissionHistoryInquiry): Promise<PastMission[]> {
		const { siteId, missionStatus, robotId, from, to, before } = input;
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		const query = this.missionRepository
			.createQueryBuilder('mission')
			.where({ siteId, missionStatus: missionStatus ?? In(CLOSED_STATUSES), ...(robotId && { robotId }) })
			.orderBy({ 'mission.createdAt': 'DESC', 'mission.id': 'DESC' })
			.limit(PAGE);
		if (from) query.andWhere('mission.createdAt >= :from', { from });
		if (to) query.andWhere('mission.createdAt < :to', { to });
		if (before) {
			// The time alone would skip missions that were created in the same millisecond.
			query.andWhere(
				`(mission.createdAt, mission.id) < (SELECT m."createdAt", m."id" FROM "missions" m WHERE m."id" = :before)`,
				{ before },
			);
		}
		const missions = await query.getMany();
		const events = await this.missionRepository.manager.find(MissionEventEntity, {
			where: { missionId: In(missions.map(({ id }) => id)) },
			order: { id: 'ASC' },
		});
		return missions.map((mission) => ({
			...mission,
			events: events.filter(({ missionId }) => missionId === mission.id),
		}));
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
		if ((await this.missionRepository.countBy({ siteId, missionStatus: MissionStatus.PENDING })) >= MAX_WAITING) {
			throw refusal(MissionRefusal.TOO_MANY_WAITING, `The site already has ${MAX_WAITING} waiting missions`);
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
				const [assigned] = await this.change(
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
	 * the robot reports that it has. The request is repeated by `stopUnwanted` until the robot answers.
	 */
	public async cancelMission(member: MemberEntity, { missionId: id }: CancelMissionInput): Promise<MissionEntity> {
		await this.checkAccess(member, id);
		const [mission] = [
			...(await this.change({ id, missionStatus: MissionStatus.PENDING }, { missionStatus: MissionStatus.CANCELLED })),
			...(await this.change({ id, missionStatus: WITH_ROBOT }, { missionStatus: MissionStatus.CANCELLING })),
		];
		if (!mission) throw refusal(MissionRefusal.MISSION_CLOSED, 'The mission is already closed');
		this.socketGateway.sendMission(mission);
		if (mission.missionStatus === MissionStatus.CANCELLING) {
			const robots = this.missionRepository.manager.getRepository(RobotEntity);
			await this.askToStop(await robots.findOneByOrFail({ id: mission.robotId! }), id);
		}
		return mission;
	}

	/** Moves the mission of a robot on after a new report from it. */
	public async applyState(robot: RobotEntity, state: VdaState): Promise<void> {
		const mission = await this.missionRepository.findOneBy({ robotId: robot.id, missionStatus: WITH_ROBOT });
		const progress = mission && readProgress(mission, state);
		if (progress) await this.move({ id: mission.id, missionStatus: mission.missionStatus }, progress);
		else await this.stopUnwanted(robot, state, mission);
	}

	/**
	 * Fails the missions whose robot has been silent for too long. Silence counts only while we were listening: after
	 * a restart of the API or the broker every robot gets the full time again.
	 */
	public async failSilentMissions(): Promise<void> {
		const listening = this.mqttConnection.listeningSeconds;
		if (listening >= ACCEPT_SECONDS) {
			await this.move(
				{ missionStatus: MissionStatus.ASSIGNED },
				{ missionStatus: MissionStatus.FAILED, failureCode: MissionFailure.NOT_ACCEPTED },
				`"assignedAt" < now() - interval '${ACCEPT_SECONDS} seconds'`,
			);
		}
		if (listening >= SILENCE_SECONDS) {
			await this.move(
				{ missionStatus: In([MissionStatus.ACCEPTED, MissionStatus.CANCELLING]) },
				{ missionStatus: MissionStatus.FAILED, failureCode: MissionFailure.ROBOT_LOST },
				`NOT EXISTS (SELECT 1 FROM "robots" r WHERE r."id" = "missions"."robotId"
				 AND r."reportedAt" >= now() - interval '${SILENCE_SECONDS} seconds')`,
			);
		}
	}

	/** Changes missions and tells the browsers. A failed mission raises an alarm, in the same transaction. */
	private async move(where: FindOptionsWhere<MissionEntity>, progress: Progress, condition?: string): Promise<void> {
		const [missions, alarms] = await this.missionRepository.manager.transaction(async (manager) => {
			const moved = await this.change(where, progress, condition, manager);
			const failed = moved.filter(({ missionStatus }) => missionStatus === MissionStatus.FAILED);
			const raised = failed.map((mission) =>
				manager.create(AlarmEntity, { siteId: mission.siteId, alarmCode: mission.failureCode!, mission }),
			);
			return [moved, await manager.save(raised)];
		});
		for (const mission of missions) this.socketGateway.sendMission(mission);
		for (const alarm of alarms) this.socketGateway.sendAlarm(alarm);
	}

	/**
	 * Asks a robot to stop an order that nobody wants any more: one that is being cancelled, or one whose mission was
	 * closed while the robot was silent. Every report without an answer repeats the request, so it cannot get lost.
	 */
	private async stopUnwanted(robot: RobotEntity, state: VdaState, mission: MissionEntity | null): Promise<void> {
		const isWorking = state.nodeStates.length > 0 || state.edgeStates.length > 0;
		let unwanted = mission?.missionStatus === MissionStatus.CANCELLING ? mission.id : undefined;
		if (isWorking && state.orderId !== mission?.id && isUUID(state.orderId)) {
			// Only a closed mission. One that is just being assigned is not visible here yet.
			const closed = { id: state.orderId, missionStatus: In([MissionStatus.FAILED, MissionStatus.CANCELLED]) };
			if (await this.missionRepository.existsBy(closed)) unwanted = state.orderId;
		}
		if (unwanted && !findCancel(unwanted, state)) await this.askToStop(robot, unwanted);
	}

	/** Does not throw: the next report of the robot leads here again. */
	private async askToStop(robot: RobotEntity, orderId: string): Promise<void> {
		try {
			await this.mqttConnection.send(robot, 'instantActions', buildCancel(orderId));
		} catch (error) {
			this.logger.warn(`The robot was not asked to stop order ${orderId}: ${(error as Error).message}`);
		}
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

	/** One conditional UPDATE. Returns the changed missions. */
	private async change(
		where: FindOptionsWhere<MissionEntity>,
		values: Partial<Pick<MissionEntity, 'missionStatus' | 'robotId' | 'assignedAt' | 'failureCode'>>,
		condition = 'TRUE',
		manager = this.missionRepository.manager,
	): Promise<MissionEntity[]> {
		const { raw } = await manager
			.createQueryBuilder()
			.update(MissionEntity)
			.set(values)
			.where(where)
			.andWhere(condition, values)
			.returning('*')
			.execute();
		return raw as MissionEntity[];
	}

	private async checkAccess(member: MemberEntity, id: string): Promise<void> {
		const mission = await this.missionRepository.findOneBy({ id });
		if (!mission || !(await this.siteService.findSite(member, mission.siteId))) {
			throw new ForbiddenException('No access to this mission');
		}
	}
}
