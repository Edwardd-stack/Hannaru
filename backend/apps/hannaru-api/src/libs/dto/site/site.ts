import { Field, Float, ID, ObjectType } from '@nestjs/graphql';
import { MapAreaType } from '../../enums/site.enum.js';

@ObjectType()
export class MapArea {
	@Field(() => MapAreaType)
	type: MapAreaType;

	@Field(() => String, { nullable: true })
	label?: string;

	@Field(() => Float)
	x: number;

	@Field(() => Float)
	y: number;

	@Field(() => Float)
	width: number;

	@Field(() => Float)
	height: number;
}

@ObjectType()
export class Site {
	@Field(() => ID)
	id: string;

	@Field(() => String)
	siteCode: string;

	@Field(() => String)
	siteNameKo: string;

	@Field(() => String)
	siteNameEn: string;

	@Field(() => Float, { description: 'Metres' })
	mapWidth: number;

	@Field(() => Float, { description: 'Metres' })
	mapHeight: number;

	@Field(() => [MapArea])
	mapAreas: MapArea[];
}
