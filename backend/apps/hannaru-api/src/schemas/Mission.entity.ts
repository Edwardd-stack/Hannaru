import {
	Check,
	Column,
	CreateDateColumn,
	Entity,
	Index,
	JoinColumn,
	ManyToOne,
	PrimaryGeneratedColumn,
	VersionColumn,
} from 'typeorm';
import { MissionStatus } from '../libs/enums/mission.enum.js';
import { RobotEntity } from './Robot.entity.js';
import { SiteEntity } from './Site.entity.js';

/** The unique index behind the rule "one robot, one mission at a time". */
export const ROBOT_BUSY_INDEX = 'missions_busy_robot_key';

@Entity('missions')
@Index('missions_siteId_createdAt_id_idx', ['siteId', 'createdAt', 'id'])
@Check('missions_assigned_robot_check', `"missionStatus" IN ('PENDING', 'CANCELLED') OR "robotId" IS NOT NULL`)
export class MissionEntity {
	@PrimaryGeneratedColumn('uuid')
	id: string;

	@Column({ type: 'uuid' })
	siteId: string;

	@ManyToOne(() => SiteEntity, { nullable: false, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'siteId', foreignKeyConstraintName: 'missions_siteId_fkey' })
	site?: SiteEntity;

	/** Labels of two STACK areas on the site map. */
	@Column({ type: 'text' })
	pickup: string;

	@Column({ type: 'text' })
	dropoff: string;

	@Column({ type: 'enum', enum: MissionStatus, default: MissionStatus.PENDING })
	missionStatus: MissionStatus;

	@Index(ROBOT_BUSY_INDEX, { unique: true, where: `"missionStatus" IN ('ASSIGNED', 'ACCEPTED', 'CANCELLING')` })
	@Column({ type: 'uuid', nullable: true })
	robotId: string | null;

	@ManyToOne(() => RobotEntity, { onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'robotId', foreignKeyConstraintName: 'missions_robotId_fkey' })
	robot?: RobotEntity;

	/** When the order was sent to the robot. */
	@Column({ type: 'timestamptz', precision: 3, nullable: true })
	assignedAt: Date | null;

	/** Why a mission FAILED: the `errorType` of the robot, or a code of Hannaru such as ORDER_LOST. */
	@Column({ type: 'text', nullable: true })
	failureCode: string | null;

	@CreateDateColumn({ type: 'timestamptz', precision: 3 })
	createdAt: Date;

	/** Counts every change, as for robots. */
	@VersionColumn()
	version: number;
}
