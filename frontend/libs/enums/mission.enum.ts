export enum MissionStatus {
	PENDING = 'PENDING',
	/** The order was sent, the robot has not answered yet. */
	ASSIGNED = 'ASSIGNED',
	/** The robot reports that it works on the order. */
	ACCEPTED = 'ACCEPTED',
	/** The robot was asked to stop and has not confirmed it yet. */
	CANCELLING = 'CANCELLING',
	COMPLETED = 'COMPLETED',
	FAILED = 'FAILED',
	CANCELLED = 'CANCELLED',
}
