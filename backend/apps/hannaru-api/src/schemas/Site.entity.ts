import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import type { MapAreaType } from '../libs/enums/site.enum.js';
import type { RoadMap } from '../libs/road-map.js';
import { SiteMemberEntity } from './SiteMember.entity.js';

/** A rectangle on the site map, in metres from the bottom left corner. */
export interface MapAreaShape {
	type: MapAreaType;
	label?: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

@Entity('sites')
export class SiteEntity {
	@PrimaryGeneratedColumn('uuid')
	id: string;

	/** Also the VDA 5050 `mapId` of the site. */
	@Column({ type: 'text', unique: true })
	siteCode: string;

	@Column({ type: 'text' })
	siteNameKo: string;

	@Column({ type: 'text' })
	siteNameEn: string;

	@Column({ type: 'double precision' })
	mapWidth: number;

	@Column({ type: 'double precision' })
	mapHeight: number;

	@Column({ type: 'jsonb', default: [] })
	mapAreas: MapAreaShape[];

	@Column({ type: 'jsonb', default: { nodes: [], roads: [] } })
	roadMap: RoadMap;

	@OneToMany(() => SiteMemberEntity, (siteMember) => siteMember.site)
	siteMembers?: SiteMemberEntity[];
}
