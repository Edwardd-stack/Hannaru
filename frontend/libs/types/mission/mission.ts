import type { MissionStatus } from '../../enums/mission.enum';

export interface Mission {
	id: string;
	siteId: string;
	/** Labels of two stacks on the site map. */
	pickup: string;
	dropoff: string;
	missionStatus: MissionStatus;
	robotId: string | null;
	/** Why the mission FAILED: an error type of VDA 5050 or a code of Hannaru. */
	failureCode: string | null;
	createdAt: string;
	/** Grows with every change. */
	version: number;
}

export interface MissionInput {
	siteId: string;
	pickup: string;
	dropoff: string;
}

/** A closed mission with every status that it reached, oldest first. */
export interface PastMission extends Mission {
	events: { id: string; missionStatus: MissionStatus; createdAt: string }[];
}

export interface MissionHistoryInput {
	siteId: string;
	missionStatus?: MissionStatus;
	robotId?: string;
	from?: string;
	to?: string;
	/** The id of the last mission that is already shown. */
	before?: string;
}
