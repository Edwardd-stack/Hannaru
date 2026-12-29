import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, VersionColumn } from 'typeorm';
import { RobotConnection } from '../libs/enums/robot.enum.js';
import { SiteEntity } from './Site.entity.js';

@Entity('robots')
@Unique('robots_manufacturer_serialNumber_key', ['manufacturer', 'serialNumber'])
export class RobotEntity {
	@PrimaryGeneratedColumn('uuid')
	id: string;

	@Index('robots_siteId_idx')
	@Column({ type: 'uuid' })
	siteId: string;

	@ManyToOne(() => SiteEntity, { nullable: false, onDelete: 'RESTRICT' })
	@JoinColumn({ name: 'siteId', foreignKeyConstraintName: 'robots_siteId_fkey' })
	site?: SiteEntity;

	@Column({ type: 'text' })
	robotName: string;

	@Column({ type: 'text' })
	manufacturer: string;

	@Column({ type: 'text' })
	serialNumber: string;

	@Column({ type: 'enum', enum: RobotConnection, default: RobotConnection.OFFLINE })
	connection: RobotConnection;

	@Column({ type: 'double precision', nullable: true })
	x: number | null;

	@Column({ type: 'double precision', nullable: true })
	y: number | null;

	/** Direction in radians, 0 = along the x axis, counter-clockwise. */
	@Column({ type: 'double precision', nullable: true })
	theta: number | null;

	@Column({ type: 'double precision', nullable: true })
	battery: number | null;

	@Column({ type: 'boolean', default: false })
	charging: boolean;

	@Column({ type: 'boolean', default: false })
	driving: boolean;

	/** The time the robot wrote into its newest state message. Older messages never replace newer ones. */
	@Column({ type: 'timestamptz', precision: 3, nullable: true })
	stateAt: Date | null;

	/** When that message arrived, by the clock of the database. The clock of a robot may be wrong. */
	@Column({ type: 'timestamptz', precision: 3, nullable: true })
	reportedAt: Date | null;

	/** Counts every change, so that the browser can tell which of two copies is newer. */
	@VersionColumn()
	version: number;
}
