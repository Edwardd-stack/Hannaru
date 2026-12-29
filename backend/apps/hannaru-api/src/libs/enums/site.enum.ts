import { registerEnumType } from '@nestjs/graphql';

export enum MapAreaType {
	WATER = 'WATER',
	STACK = 'STACK',
	LANE = 'LANE',
}
registerEnumType(MapAreaType, { name: 'MapAreaType' });
