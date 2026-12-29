import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, In, QueryFailedError, Repository } from 'typeorm';
import type {
	AssignMissionInput,
	CancelMissionInput,
	MissionInput,
	MissionsInquiry,
} from '../../libs/dto/mission/mission.input.js';
import { MissionRefusal, MissionStatus } from '../../libs/enums/mission.enum.js';
import { MapAreaType } from '../../libs/enums/site.enum.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { MissionEntity, ROBOT_BUSY_INDEX } from '../../schemas/Mission.entity.js';
import { SocketGateway } from '../../socket/socket.gateway.js';
import { SiteService } from '../site/site.service.js';

const OPEN = In([MissionStatus.PENDING, MissionStatus.ASSIGNED]);

const refusal = (code: MissionRefusal, message: string): ConflictException => new ConflictException({ code, message });

@Injectable()
export class MissionService {
	constructor(
		@InjectRepository(MissionEntity) private readonly missionRepository: Repository<MissionEntity>,
		private readonly siteService: SiteService,
		private readonly socketGateway: SocketGateway,
	) {}

	public async getMissions(member: MemberEntity, { siteId }: MissionsInquiry): Promise<MissionEntity[]> {
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		return this.missionRepository.find({ where: { siteId, missionStatus: OPEN }, order: { createdAt: 'ASC' } });
	}

	public async createMission(member: MemberEntity, input: MissionInput): Promise<MissionEntity> {
		const { siteId, pickup, dropoff } = input;
		const site = await this.siteService.findSite(member, siteId);
		if (!site) throw new ForbiddenException('No access to this site');

		const stations = site.mapAreas.filter(({ type }) => type === MapAreaType.STACK).map(({ label }) => label);
		if (pickup === dropoff || !stations.includes(pickup) || !stations.includes(dropoff)) {
			throw refusal(MissionRefusal.UNKNOWN_STATION, 'Pickup and dropoff must be two different stacks of the site');
		}
		const mission = await this.missionRepository.save(this.missionRepository.create({ siteId, pickup, dropoff }));
		this.socketGateway.sendMission(mission);
		return mission;
	}

	/**
	 * Chooses the robot for a waiting mission. All conditions stand in one UPDATE, and a unique index allows a robot
	 * one assigned mission. So of two simultaneous requests for the same mission or the same robot, one is refused.
	 */
	public async assignMission(member: MemberEntity, input: AssignMissionInput): Promise<MissionEntity> {
		const { missionId, robotId } = input;
		await this.checkAccess(member, missionId);
		try {
			const mission = await this.change(
				{ id: missionId, missionStatus: MissionStatus.PENDING },
				{ missionStatus: MissionStatus.ASSIGNED, robotId },
				`EXISTS (SELECT 1 FROM "robots" r WHERE r."id" = :robotId AND r."siteId" = "missions"."siteId"
				 AND r."connection" = 'ONLINE')`,
			);
			if (mission) return mission;
		} catch (error) {
			if (error instanceof QueryFailedError && error.driverError.constraint === ROBOT_BUSY_INDEX) {
				throw refusal(MissionRefusal.ROBOT_BUSY, 'The robot already has a mission');
			}
			throw error;
		}
		const isPending = await this.missionRepository.existsBy({ id: missionId, missionStatus: MissionStatus.PENDING });
		throw isPending
			? refusal(MissionRefusal.ROBOT_UNAVAILABLE, 'The robot is not online at this site')
			: refusal(MissionRefusal.MISSION_NOT_PENDING, 'The mission is already assigned or cancelled');
	}

	public async cancelMission(member: MemberEntity, { missionId }: CancelMissionInput): Promise<MissionEntity> {
		await this.checkAccess(member, missionId);
		const mission = await this.change(
			{ id: missionId, missionStatus: OPEN },
			{ missionStatus: MissionStatus.CANCELLED },
		);
		if (!mission) throw refusal(MissionRefusal.MISSION_CLOSED, 'The mission is already closed');
		return mission;
	}

	/** One conditional UPDATE. Returns the changed mission after telling the browsers, or null if nothing matched. */
	private async change(
		where: FindOptionsWhere<MissionEntity>,
		values: { missionStatus: MissionStatus; robotId?: string },
		condition = 'TRUE',
	): Promise<MissionEntity | null> {
		const { raw } = await this.missionRepository
			.createQueryBuilder()
			.update()
			.set(values)
			.where(where)
			.andWhere(condition, values)
			.returning('*')
			.execute();
		const mission = (raw as MissionEntity[])[0] ?? null;
		if (mission) this.socketGateway.sendMission(mission);
		return mission;
	}

	private async checkAccess(member: MemberEntity, id: string): Promise<void> {
		const mission = await this.missionRepository.findOneBy({ id });
		if (!mission || !(await this.siteService.findSite(member, mission.siteId))) {
			throw new ForbiddenException('No access to this mission');
		}
	}
}
