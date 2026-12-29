import type { MapAreaType } from '../../enums/site.enum';

export interface MapArea {
	type: MapAreaType;
	label: string | null;
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Site {
	id: string;
	siteCode: string;
	siteNameKo: string;
	siteNameEn: string;
	mapWidth: number;
	mapHeight: number;
	mapAreas: MapArea[];
}
