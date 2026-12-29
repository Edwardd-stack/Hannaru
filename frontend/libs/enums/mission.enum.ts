export enum MissionStatus {
	PENDING = 'PENDING',
	/** The order was sent, the robot has not answered yet. */
	ASSIGNED = 'ASSIGNED',
	/** The robot reports that it works on the order. */
	ACCEPTED = 'ACCEPTED',
	COMPLETED = 'COMPLETED',
	FAILED = 'FAILED',
	CANCELLED = 'CANCELLED',
}
