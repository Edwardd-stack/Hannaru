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

/** From these a mission never moves on. */
export const CLOSED_STATUSES = [MissionStatus.COMPLETED, MissionStatus.FAILED, MissionStatus.CANCELLED];

/** Why a command was refused, as `extensions.code` of the GraphQL error. */
export enum MissionRefusal {
	UNKNOWN_STATION = 'UNKNOWN_STATION',
	TOO_MANY_WAITING = 'TOO_MANY_WAITING',
	MISSION_NOT_PENDING = 'MISSION_NOT_PENDING',
	MISSION_CLOSED = 'MISSION_CLOSED',
	ROBOT_UNAVAILABLE = 'ROBOT_UNAVAILABLE',
	ROBOT_BUSY = 'ROBOT_BUSY',
	ROBOT_OFF_ROAD = 'ROBOT_OFF_ROAD',
	NO_ROUTE = 'NO_ROUTE',
	ORDER_NOT_SENT = 'ORDER_NOT_SENT',
}

/** Failures that Hannaru finds itself. All others carry the `errorType` of the robot. */
export enum MissionFailure {
	/** The robot did not take the order in time. */
	NOT_ACCEPTED = 'NOT_ACCEPTED',
	/** The robot fell silent during the mission. */
	ROBOT_LOST = 'ROBOT_LOST',
	/** The robot is there, but has forgotten the order. */
	ORDER_LOST = 'ORDER_LOST',
	ACTION_FAILED = 'ACTION_FAILED',
}
