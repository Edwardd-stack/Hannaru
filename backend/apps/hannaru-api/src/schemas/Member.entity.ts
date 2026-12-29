import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { MemberRole, MemberStatus } from '../libs/enums/member.enum.js';

@Entity('members')
export class MemberEntity {
	@PrimaryGeneratedColumn('uuid')
	id: string;

	@Column({ type: 'text', unique: true })
	loginId: string;

	/** A bcrypt hash. Left out of every query that does not ask for it by name. */
	@Column({ type: 'text', select: false })
	memberPassword?: string;

	@Column({ type: 'text' })
	memberName: string;

	@Column({ type: 'enum', enum: MemberRole, default: MemberRole.OPERATOR })
	memberRole: MemberRole;

	@Column({ type: 'enum', enum: MemberStatus, default: MemberStatus.ACTIVE })
	memberStatus: MemberStatus;
}
