import type { RobotConnection } from '../../enums/robot.enum';

export interface Robot {
	id: string;
	siteId: string;
	robotName: string;
	manufacturer: string;
	serialNumber: string;
	connection: RobotConnection;
	/** Metres from the bottom left corner of the site. */
	x: number | null;
	y: number | null;
	/** Radians, counter-clockwise from the x axis. */
	theta: number | null;
	/** Percent. */
	battery: number | null;
	charging: boolean;
	driving: boolean;
	stateAt: string | null;
	/** Grows with every change. */
	version: number;
}
