import { MissionStatus } from './enums/mission.enum';
import { RobotConnection } from './enums/robot.enum';
import type { Mission } from './types/mission/mission';
import type { Robot } from './types/robot/robot';

export type RobotState = 'driving' | 'charging' | 'idle' | 'lost' | 'away';

/** Decides the colour of a robot, the same on the map and in the lists. */
export const stateOf = ({ connection, charging, driving }: Robot): RobotState => {
	if (connection === RobotConnection.CONNECTION_BROKEN) return 'lost';
	if (connection !== RobotConnection.ONLINE) return 'away';
	if (charging) return 'charging';
	return driving ? 'driving' : 'idle';
};

/** The key of the text for what the robot does, or for why it is not online. */
export const stateTextOf = (robot: Robot): string => {
	const state = stateOf(robot);
	return state === 'lost' || state === 'away' ? `connection.${robot.connection}` : `activity.${state}`;
};

/** A name short enough for the map: HNR-007 is 7. */
export const markOf = ({ serialNumber }: Robot): string =>
	serialNumber.match(/\d{1,3}$/)?.[0].replace(/^0+(?=\d)/, '') ?? serialNumber.slice(-3);

/** Where the mission that the robot works on ends. */
export const goalOf = ({ id }: Robot, missions: Mission[]): string | undefined =>
	missions.find(({ robotId, missionStatus }) => robotId === id && missionStatus === MissionStatus.ACCEPTED)?.dropoff;
