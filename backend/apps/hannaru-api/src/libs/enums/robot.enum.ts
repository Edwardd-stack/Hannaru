import { registerEnumType } from '@nestjs/graphql';

/** The connection states of VDA 5050. */
export enum RobotConnection {
	ONLINE = 'ONLINE',
	OFFLINE = 'OFFLINE',
	HIBERNATING = 'HIBERNATING',
	CONNECTION_BROKEN = 'CONNECTION_BROKEN',
}
registerEnumType(RobotConnection, { name: 'RobotConnection' });
