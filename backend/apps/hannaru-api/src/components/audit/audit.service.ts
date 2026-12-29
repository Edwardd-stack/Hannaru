import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { type EntityTarget, type FindOptionsWhere, IsNull, LessThan, Repository } from 'typeorm';
import type { AuditLogsInquiry } from '../../libs/dto/audit/audit-log.input.js';
import { AlarmEntity } from '../../schemas/Alarm.entity.js';
import { type AuditInput, AuditLogEntity } from '../../schemas/AuditLog.entity.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { MissionEntity } from '../../schemas/Mission.entity.js';
import { SiteEntity } from '../../schemas/Site.entity.js';
import { SiteService } from '../site/site.service.js';

const PAGE = 50;

/** Only these fields of an input are kept, so that a password of a future command never lands in the log. */
const KEPT = ['siteId', 'missionId', 'robotId', 'alarmId', 'pickup', 'dropoff'] as const;
const KEPT_LENGTH = 50;

const resultOf = (error: unknown): string => {
	if (!(error instanceof HttpException)) return HttpStatus[HttpStatus.INTERNAL_SERVER_ERROR];
	const { code } = error.getResponse() as { code?: string };
	return code ?? HttpStatus[error.getStatus()];
};

@Injectable()
export class AuditService {
	private readonly logger = new Logger(AuditService.name);

	constructor(
		@InjectRepository(AuditLogEntity) private readonly auditRepository: Repository<AuditLogEntity>,
		private readonly siteService: SiteService,
	) {}

	/** Newest first. */
	public async getAuditLogs(member: MemberEntity, { siteId, before }: AuditLogsInquiry): Promise<AuditLogEntity[]> {
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		return this.auditRepository.find({
			where: { siteId, ...(before && { id: LessThan(before) }) },
			relations: { member: true, mission: true },
			order: { id: 'DESC' },
			take: PAGE,
		});
	}

	/** Records a command before it runs. When this fails, the command must not run. */
	public async begin(member: MemberEntity, command: string, asked: Record<string, unknown> = {}): Promise<string> {
		const input: AuditInput = {};
		for (const key of KEPT) {
			const value = asked[key];
			if (typeof value === 'string') input[key] = value.slice(0, KEPT_LENGTH);
		}
		const { manager } = this.auditRepository;
		const find = <T extends { id: string }>(entity: EntityTarget<T>, id?: string): Promise<T | null> =>
			isUUID(id) ? manager.findOneBy(entity, { id } as FindOptionsWhere<T>) : Promise.resolve(null);
		const alarm = await find(AlarmEntity, input.alarmId);
		const mission = alarm?.mission ?? (await find(MissionEntity, input.missionId));
		const site = await find(SiteEntity, mission?.siteId ?? input.siteId);
		const { identifiers } = await this.auditRepository.insert({
			memberId: member.id,
			command,
			input,
			siteId: site?.id ?? null,
			missionId: mission?.id ?? null,
		});
		return identifiers[0].id;
	}

	/** Never throws: the command has already ended, and its answer must not change. The record then stays without a result. */
	public async end(id: string, error?: unknown, createdMissionId?: string): Promise<void> {
		try {
			await this.auditRepository.update(
				{ id, result: IsNull() },
				{ result: error ? resultOf(error) : 'OK', ...(createdMissionId && { missionId: createdMissionId }) },
			);
		} catch (failure) {
			this.logger.error(`The result of command ${id} was not recorded: ${(failure as Error).message}`);
		}
	}
}
