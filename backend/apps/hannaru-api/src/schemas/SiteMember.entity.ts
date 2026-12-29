import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm';
import { MemberEntity } from './Member.entity.js';
import { SiteEntity } from './Site.entity.js';

/** Which member works at which site. `Relation` keeps the circular import with Site.entity out of the built code. */
@Entity('site_members')
export class SiteMemberEntity {
	@PrimaryColumn({ type: 'uuid' })
	siteId: string;

	@Index('site_members_memberId_idx')
	@PrimaryColumn({ type: 'uuid' })
	memberId: string;

	@ManyToOne(() => SiteEntity, (site) => site.siteMembers, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'siteId', foreignKeyConstraintName: 'site_members_siteId_fkey' })
	site?: Relation<SiteEntity>;

	@ManyToOne(() => MemberEntity, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'memberId', foreignKeyConstraintName: 'site_members_memberId_fkey' })
	member?: MemberEntity;
}
