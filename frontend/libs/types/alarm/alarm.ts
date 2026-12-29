import type { Mission } from '../mission/mission';

export interface Alarm {
	id: string;
	siteId: string;
	/** The `failureCode` of the mission. */
	alarmCode: string;
	/** As it was when the alarm was raised. */
	mission: Pick<Mission, 'id' | 'pickup' | 'dropoff' | 'robotId'>;
	createdAt: string;
	acknowledgedAt: string | null;
	/** Grows with every change. */
	version: number;
}
