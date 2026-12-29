import { registerEnumType } from '@nestjs/graphql';

/** ASSIGNED only means that a robot is chosen. Whether the robot accepts is for the robot to report. */
export enum MissionStatus {
	PENDING = 'PENDING',
	ASSIGNED = 'ASSIGNED',
	CANCELLED = 'CANCELLED',
}
registerEnumType(MissionStatus, { name: 'MissionStatus' });

/** Why a command was refused, as `extensions.code` of the GraphQL error. */
export enum MissionRefusal {
	UNKNOWN_STATION = 'UNKNOWN_STATION',
	MISSION_NOT_PENDING = 'MISSION_NOT_PENDING',
	MISSION_CLOSED = 'MISSION_CLOSED',
	ROBOT_UNAVAILABLE = 'ROBOT_UNAVAILABLE',
	ROBOT_BUSY = 'ROBOT_BUSY',
}
