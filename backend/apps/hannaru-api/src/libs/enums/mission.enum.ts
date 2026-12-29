import { registerEnumType } from '@nestjs/graphql';

/** ASSIGNED means that the order was sent. From there on only the robot's own reports change the status. */
export enum MissionStatus {
	PENDING = 'PENDING',
	ASSIGNED = 'ASSIGNED',
	ACCEPTED = 'ACCEPTED',
	/** The robot was asked to stop. It is still busy until it reports that it has. */
	CANCELLING = 'CANCELLING',
	COMPLETED = 'COMPLETED',
	FAILED = 'FAILED',
	CANCELLED = 'CANCELLED',
}
registerEnumType(MissionStatus, { name: 'MissionStatus' });

/** Why a command was refused, as `extensions.code` of the GraphQL error. */
export enum MissionRefusal {
	UNKNOWN_STATION = 'UNKNOWN_STATION',
	MISSION_NOT_PENDING = 'MISSION_NOT_PENDING',
	MISSION_CLOSED = 'MISSION_CLOSED',
	MISSION_WITH_ROBOT = 'MISSION_WITH_ROBOT',
	ROBOT_UNAVAILABLE = 'ROBOT_UNAVAILABLE',
	ROBOT_BUSY = 'ROBOT_BUSY',
	ROBOT_OFF_ROAD = 'ROBOT_OFF_ROAD',
	NO_ROUTE = 'NO_ROUTE',
	ORDER_NOT_SENT = 'ORDER_NOT_SENT',
	CANCEL_NOT_SENT = 'CANCEL_NOT_SENT',
}
