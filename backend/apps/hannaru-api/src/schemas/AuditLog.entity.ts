import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { MemberEntity } from './Member.entity.js';
import { MissionEntity } from './Mission.entity.js';
import { SiteEntity } from './Site.entity.js';

/** What a member asked for. Unchecked, because refused commands are recorded too. */
export interface AuditInput {
	siteId?: string;
	missionId?: string;
	robotId?: string;
	alarmId?: string;
	pickup?: string;
	dropoff?: string;
}

/** One command of a member. A trigger in the database keeps finished records from being changed or deleted. */
@Entity('audit_logs')
@Index('audit_logs_siteId_id_idx', ['siteId', 'id'])
export class AuditLogEntity {
	/** Grows with every command. PostgreSQL returns a bigint as a string. */
	@PrimaryGeneratedColumn('identity', { type: 'bigint', generatedIdentity: 'ALWAYS' })
	id: string;

	@Column({ type: 'uuid' })
	memberId: string;

	@ManyToOne(() => MemberEntity, { nullable: false, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'memberId', foreignKeyConstraintName: 'audit_logs_memberId_fkey' })
	member: MemberEntity;

	/** The name of the mutation. */
	@Column({ type: 'text' })
	command: string;

	@Column({ type: 'jsonb' })
	input: AuditInput;

	/** The site that the command was about, also when the member has no access to it. Null when there is no such site. */
	@Column({ type: 'uuid', nullable: true })
	siteId: string | null;

	@ManyToOne(() => SiteEntity, { onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'siteId', foreignKeyConstraintName: 'audit_logs_siteId_fkey' })
	site?: SiteEntity;

	@Column({ type: 'uuid', nullable: true })
	missionId: string | null;

	@ManyToOne(() => MissionEntity, { onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'missionId', foreignKeyConstraintName: 'audit_logs_missionId_fkey' })
	mission: MissionEntity | null;

	/** OK or the code of the refusal. Null until the command has ended, and for ever if the API stopped before that. */
	@Column({ type: 'text', nullable: true })
	result: string | null;

	@CreateDateColumn({ type: 'timestamptz', precision: 3 })
	createdAt: Date;
}
