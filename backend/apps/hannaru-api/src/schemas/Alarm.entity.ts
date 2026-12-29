import {
	Column,
	CreateDateColumn,
	Entity,
	Index,
	JoinColumn,
	ManyToOne,
	PrimaryGeneratedColumn,
	VersionColumn,
} from 'typeorm';
import { MemberEntity } from './Member.entity.js';
import { MissionEntity } from './Mission.entity.js';
import { SiteEntity } from './Site.entity.js';

/** Something that a person has to look at. It stays on the screen of the site until somebody acknowledges it. */
@Entity('alarms')
export class AlarmEntity {
	@PrimaryGeneratedColumn('uuid')
	id: string;

	@Index('alarms_siteId_idx')
	@Column({ type: 'uuid' })
	siteId: string;

	@ManyToOne(() => SiteEntity, { nullable: false, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'siteId', foreignKeyConstraintName: 'alarms_siteId_fkey' })
	site?: SiteEntity;

	/** The `failureCode` of the mission. */
	@Column({ type: 'text' })
	alarmCode: string;

	@Column({ type: 'uuid' })
	missionId: string;

	@ManyToOne(() => MissionEntity, { nullable: false, eager: true, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'missionId', foreignKeyConstraintName: 'alarms_missionId_fkey' })
	mission: MissionEntity;

	@CreateDateColumn({ type: 'timestamptz', precision: 3 })
	createdAt: Date;

	@Column({ type: 'timestamptz', precision: 3, nullable: true })
	acknowledgedAt: Date | null;

	@Column({ type: 'uuid', nullable: true })
	acknowledgedById: string | null;

	@ManyToOne(() => MemberEntity, { onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'acknowledgedById', foreignKeyConstraintName: 'alarms_acknowledgedById_fkey' })
	acknowledgedBy?: MemberEntity;

	/** Counts every change, as for robots. */
	@VersionColumn()
	version: number;
}
