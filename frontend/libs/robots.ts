import type { Robot } from './types/robot/robot';

export type RobotsById = Record<string, Robot>;

/**
 * Adds the answer of the API to the live robots. While the request was on its way, a live message may already
 * have brought something newer; that one stays.
 */
export const mergeSnapshot = (live: RobotsById, snapshot: Robot[]): RobotsById =>
	Object.fromEntries(
		snapshot.map((robot) => {
			const current = live[robot.id];
			return [robot.id, current && current.version > robot.version ? current : robot];
		}),
	);
