import { useEffect, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { io } from 'socket.io-client';
import { GET_SESSION, GET_SITE_STATE } from '../../apollo/user/query';
import { API_URL } from '../config';
import { MissionStatus } from '../enums/mission.enum';
import { mergeOne, mergeSnapshot, type ById } from '../live';
import type { Alarm } from '../types/alarm/alarm';
import type { Mission } from '../types/mission/mission';
import type { Robot } from '../types/robot/robot';

export type LiveStatus = 'connecting' | 'live' | 'lost';

interface SiteState {
	robots: ById<Robot>;
	missions: ById<Mission>;
	alarms: ById<Alarm>;
}

/** More belong in the history, not on the live page. */
const ENDED_SHOWN = 5;

const EMPTY: SiteState = { robots: {}, missions: {}, alarms: {} };

export interface LiveSite {
	robots: Robot[];
	/** Open missions, oldest first, then the last ones that ended while this page was open. */
	missions: Mission[];
	/** Not acknowledged yet, newest first. */
	alarms: Alarm[];
	status: LiveStatus;
}

/**
 * The robots, missions and alarms of one site, live. Every connection, also one after a loss, first joins the room of the
 * site and then loads everything, so nothing that happened in between is missed. When the server refuses, the page
 * asks again who is logged in, and goes to the login page if nobody is.
 */
export const useLiveSite = (siteId: string | undefined): LiveSite => {
	const client = useApolloClient();
	const [state, setState] = useState<SiteState>(EMPTY);
	const [status, setStatus] = useState<LiveStatus>('connecting');

	useEffect(() => {
		if (!siteId) return;
		let active = true;
		/** Only what came live since this connection opened. Older state may lack changes, so it is replaced. */
		let live = EMPTY;
		const socket = io(API_URL, { transports: ['websocket'] });

		const askSession = () => void client.refetchQueries({ include: [GET_SESSION] }).catch(() => undefined);

		const load = async (): Promise<void> => {
			try {
				const { ok } = await socket.timeout(5000).emitWithAck('joinSite', siteId);
				if (!ok) {
					askSession();
					throw new Error('No access to this site');
				}
				const { data } = await client.query({
					query: GET_SITE_STATE,
					variables: { robots: { siteId }, missions: { siteId }, alarms: { siteId } },
					fetchPolicy: 'network-only',
				});
				if (!active || !socket.connected || !data) return;
				live = {
					robots: mergeSnapshot(live.robots, data.getRobots),
					missions: mergeSnapshot(live.missions, data.getMissions),
					alarms: mergeSnapshot(live.alarms, data.getAlarms),
				};
				setState(live);
				setStatus('live');
			} catch {
				if (active) setStatus('lost');
			}
		};

		socket.on('connect', () => {
			live = EMPTY;
			void load();
		});
		socket.on('connect_error', ({ message }) => {
			setStatus('lost');
			if (message === 'UNAUTHENTICATED') askSession();
			// Socket.IO tries again by itself when the network failed, but not when the server refused.
			else if (!socket.active) setTimeout(() => active && socket.connect(), 3000);
		});
		socket.on('disconnect', (reason) => {
			if (!active) return;
			setStatus('lost');
			if (reason === 'io server disconnect') socket.connect(); // The login expired: ask once more.
		});
		socket.on('robotUpdated', (robot: Robot) => {
			live = { ...live, robots: mergeOne(live.robots, robot) };
			setState((shown) => ({ ...shown, robots: mergeOne(shown.robots, robot) }));
		});
		socket.on('missionUpdated', (mission: Mission) => {
			live = { ...live, missions: mergeOne(live.missions, mission) };
			setState((shown) => ({ ...shown, missions: mergeOne(shown.missions, mission) }));
		});
		socket.on('alarmUpdated', (alarm: Alarm) => {
			live = { ...live, alarms: mergeOne(live.alarms, alarm) };
			setState((shown) => ({ ...shown, alarms: mergeOne(shown.alarms, alarm) }));
		});

		return () => {
			active = false;
			socket.disconnect();
			setState(EMPTY);
			setStatus('connecting');
		};
	}, [client, siteId]);

	const missions = Object.values(state.missions).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
	/** A cancelled mission is worth showing only when a robot had to stop for it. */
	const isShownAtEnd = ({ missionStatus, robotId }: Mission) =>
		missionStatus === MissionStatus.COMPLETED ||
		missionStatus === MissionStatus.FAILED ||
		(missionStatus === MissionStatus.CANCELLED && robotId !== null);

	return {
		robots: Object.values(state.robots).sort((a, b) => a.serialNumber.localeCompare(b.serialNumber)),
		missions: [
			...missions.filter((mission) => !isShownAtEnd(mission) && mission.missionStatus !== MissionStatus.CANCELLED),
			...missions.filter(isShownAtEnd).slice(-ENDED_SHOWN),
		],
		alarms: Object.values(state.alarms)
			.filter(({ acknowledgedAt }) => !acknowledgedAt)
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
		status,
	};
};
