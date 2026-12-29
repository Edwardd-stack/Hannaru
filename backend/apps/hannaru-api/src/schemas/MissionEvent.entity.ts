import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { MissionStatus } from '../libs/enums/mission.enum.js';
import { MissionEntity } from './Mission.entity.js';

/** One status that a mission reached. A trigger on `missions` writes these, so no code can forget to. */
@Entity('mission_events')
@Index('mission_events_missionId_id_idx', ['missionId', 'id'])
export class MissionEventEntity {
	/** Grows with every change of a mission. A string, because it is a bigint. */
	@PrimaryGeneratedColumn('identity', { type: 'bigint', generatedIdentity: 'ALWAYS' })
	id: string;

	@Column({ type: 'uuid' })
	missionId: string;

	@ManyToOne(() => MissionEntity, { nullable: false, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'missionId', foreignKeyConstraintName: 'mission_events_missionId_fkey' })
	mission?: MissionEntity;

	@Column({ type: 'enum', enum: MissionStatus, enumName: 'missions_missionstatus_enum' })
	missionStatus: MissionStatus;

	/** The real time. now() is the start of the transaction, which may have waited for the change before this one. */
	@Column({ type: 'timestamptz', precision: 3, default: () => 'clock_timestamp()' })
	createdAt: Date;
}
