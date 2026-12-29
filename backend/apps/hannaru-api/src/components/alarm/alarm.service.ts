import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import type { AcknowledgeAlarmInput, AlarmsInquiry } from '../../libs/dto/alarm/alarm.input.js';
import { AlarmEntity } from '../../schemas/Alarm.entity.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { SocketGateway } from '../../socket/socket.gateway.js';
import { SiteService } from '../site/site.service.js';

@Injectable()
export class AlarmService {
	constructor(
		@InjectRepository(AlarmEntity) private readonly alarmRepository: Repository<AlarmEntity>,
		private readonly siteService: SiteService,
		private readonly socketGateway: SocketGateway,
	) {}

	public async getAlarms(member: MemberEntity, { siteId }: AlarmsInquiry): Promise<AlarmEntity[]> {
		if (!(await this.siteService.findSite(member, siteId))) throw new ForbiddenException('No access to this site');
		return this.alarmRepository.find({ where: { siteId, acknowledgedAt: IsNull() }, order: { createdAt: 'ASC' } });
	}

	/** Records who has seen the alarm. Only the first one counts, also when two press at the same moment. */
	public async acknowledgeAlarm(member: MemberEntity, { alarmId: id }: AcknowledgeAlarmInput): Promise<AlarmEntity> {
		const found = await this.alarmRepository.findOneBy({ id });
		if (!found || !(await this.siteService.findSite(member, found.siteId))) {
			throw new ForbiddenException('No access to this alarm');
		}
		const { affected } = await this.alarmRepository.update(
			{ id, acknowledgedAt: IsNull() },
			{ acknowledgedAt: new Date(), acknowledgedById: member.id },
		);
		if (!affected) {
			throw new ConflictException({ code: 'ALARM_ACKNOWLEDGED', message: 'Somebody has already acknowledged it' });
		}
		const alarm = await this.alarmRepository.findOneByOrFail({ id });
		this.socketGateway.sendAlarm(alarm);
		return alarm;
	}
}
